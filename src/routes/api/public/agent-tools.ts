import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";

/**
 * ElevenLabs agent tool webhook.
 *
 * The agent (configured in the ElevenLabs dashboard) calls this endpoint
 * for every tool invocation. The request is HMAC-signed with
 * ELEVENLABS_TOOL_SECRET; the body carries:
 *
 *   {
 *     "tool": "create_task",
 *     "user_id": "<acting user's auth.users.id>",
 *     "args": { ... }
 *   }
 *
 * The dispatcher uses the service-role client to enforce ownership / role,
 * runs the operation, and returns a compact JSON result the agent can read
 * back to the user.
 */

const ENVELOPE = z.object({
  tool: z.string().min(1),
  user_id: z.string().uuid(),
  args: z.record(z.string(), z.any()).optional().default({}),
  conversation_id: z.string().optional().nullable(),
});

function verifySignature(body: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const a = Buffer.from(header.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function verifyBearer(header: string | null, secret: string): boolean {
  if (!header) return false;
  const a = Buffer.from(header.trim());
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export const Route = createFileRoute("/api/public/agent-tools")({
  server: {
    handlers: {
      OPTIONS: async () =>
        new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "content-type, x-tool-signature",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
          },
        }),
      POST: async ({ request }) => {
        const secret = process.env.ELEVENLABS_TOOL_SECRET;
        if (!secret) return json({ error: "tool secret missing" }, 500);

        const raw = await request.text();
        const sig = request.headers.get("x-tool-signature");
        const bearer = request.headers.get("x-tool-bearer");
        const okSig = verifySignature(raw, sig, secret);
        const okBearer = verifyBearer(bearer, secret);
        if (!okSig && !okBearer) {
          return json({ error: "invalid signature" }, 401);
        }

        let payload: z.infer<typeof ENVELOPE>;
        try {
          payload = ENVELOPE.parse(JSON.parse(raw));
        } catch (e) {
          return json({ error: "invalid body", detail: String(e) }, 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const conversation_id =
          payload.conversation_id ??
          request.headers.get("x-conversation-id") ??
          null;
        const started = Date.now();
        try {
          const result = await dispatch(supabaseAdmin, payload);
          void logCall(supabaseAdmin, payload, conversation_id, Date.now() - started, true);
          return json({ ok: true, result });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          const code = classifyError(message);
          const hint = hintFor(code, message);
          void logCall(supabaseAdmin, payload, conversation_id, Date.now() - started, false, code, message);
          return json({ ok: false, code, error: message, hint }, 200);
        }
      },
    },
  },
});

function classifyError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("forbidden") || m.includes("admin only")) return "forbidden";
  if (m.includes("missing required")) return "missing_argument";
  if (m.includes("unknown tool")) return "unknown_tool";
  if (m.includes("unknown admin")) return "unknown_tool";
  if (m.includes("invalid input syntax for type uuid")) return "invalid_uuid";
  if (m.includes("invalid input syntax for type date") || m.includes("invalid input syntax for type timestamp")) return "invalid_date";
  if (m.includes("violates row-level security")) return "rls_denied";
  if (m.includes("violates foreign key")) return "fk_violation";
  if (m.includes("violates not-null")) return "missing_argument";
  return "internal_error";
}

function hintFor(code: string, _msg: string): string | undefined {
  switch (code) {
    case "forbidden": return "This tool requires admin access.";
    case "missing_argument": return "Re-check the tool's required arguments and call again with the missing field.";
    case "unknown_tool": return "Pick a tool from the registered list — names are case-sensitive.";
    case "invalid_uuid": return "Pass the id returned from a previous list_* call — do not invent ids.";
    case "invalid_date": return "Use ISO 8601: dates as YYYY-MM-DD, timestamps as YYYY-MM-DDTHH:MM:SSZ.";
    case "rls_denied": return "The user does not own this row. Verify the id belongs to this user.";
    default: return undefined;
  }
}

async function logCall(
  s: any,
  payload: z.infer<typeof ENVELOPE>,
  conversation_id: string | null,
  latency_ms: number,
  ok: boolean,
  error_code?: string,
  error_message?: string,
) {
  try {
    // Truncate args so we never persist huge payloads / private bodies.
    const safeArgs = sanitizeArgs(payload.tool, payload.args);
    await s.from("voice_tool_calls").insert({
      user_id: payload.user_id,
      tool: payload.tool,
      conversation_id,
      ok,
      error_code: error_code ?? null,
      error_message: error_message ? error_message.slice(0, 500) : null,
      latency_ms,
      args: safeArgs,
    });
  } catch { /* never block the response on logging */ }
}

function sanitizeArgs(tool: string, args: Record<string, any>): Record<string, any> {
  // Vault note bodies are private — never persist their contents in audit.
  if (tool === "add_vault_note" || tool === "update_vault_note") {
    const { body, ...rest } = args;
    return { ...rest, body: body ? `[${String(body).length} chars]` : undefined };
  }
  const json = JSON.stringify(args);
  if (json.length <= 2000) return args;
  return { _truncated: true, preview: json.slice(0, 1800) };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

// ---------- Dispatcher ----------
type Admin = Awaited<ReturnType<typeof loadAdmin>>;
async function loadAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function dispatch(
  s: Admin,
  { tool, user_id, args }: z.infer<typeof ENVELOPE>,
) {
  const own = (q: any) => q.eq("user_id", user_id);

  switch (tool) {
    // ----- Reads -----
    case "list_priorities": {
      const { data, error } = await own(s.from("priorities").select("*").eq("is_private", false).order("position"));
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_tasks": {
      const area = (args.area as string | undefined) ?? null;
      let q = own(s.from("tasks").select("*").eq("is_private", false).eq("done", false).order("created_at"));
      if (area) q = q.eq("area", area);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_expenses": {
      let q = own(s.from("expenses").select("*").eq("is_private", false).order("due_date", { nullsFirst: false }));
      const stage = args.reimbursement_status as string | undefined;
      if (args.reimbursable_only === true || stage) q = q.eq("reimbursable", true);
      if (stage === "pending") q = q.is("submitted_at", null).is("reimbursed_at", null);
      if (stage === "submitted") q = q.not("submitted_at", "is", null).is("reimbursed_at", null);
      if (stage === "reimbursed") q = q.not("reimbursed_at", "is", null);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []).map((r: any) => ({
        ...r,
        reimbursement_status: r.reimbursed_at ? "reimbursed" : r.submitted_at ? "submitted" : r.reimbursable ? "pending" : "not_reimbursable",
      }));
    }
    case "list_pawn": {
      const { data, error } = await own(s.from("pawn_items").select("*").is("deleted_at", null).eq("is_private", false).eq("status", "active").order("deadline"));
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_grocery": {
      const { data, error } = await own(s.from("grocery_items").select("*").eq("is_private", false).eq("checked", false).order("position"));
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_calendar": {
      const from = (args.from as string) ?? new Date().toISOString().slice(0, 10);
      const to = (args.to as string) ?? new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
      const [t, e, p, a] = await Promise.all([
        own(s.from("tasks").select("id,title,area,due_date").eq("is_private", false).gte("due_date", from).lte("due_date", to)),
        own(s.from("expenses").select("id,name,amount,due_date").eq("is_private", false).gte("due_date", from).lte("due_date", to)),
        own(s.from("pawn_items").select("id,item,amount,deadline").is("deleted_at", null).eq("is_private", false).gte("deadline", from).lte("deadline", to)),
        own(s.from("appointments").select("id,title,location,starts_at,ends_at,all_day,recurrence").eq("is_private", false).is("deleted_at", null).gte("starts_at", `${from}T00:00:00Z`).lte("starts_at", `${to}T23:59:59Z`)),
      ]);
      return { tasks: t.data ?? [], expenses: e.data ?? [], pawn: p.data ?? [], appointments: a.data ?? [] };
    }

    // ----- Appointments -----
    case "list_appointments": {
      const { data, error } = await own(
        s.from("appointments").select("*").eq("is_private", false).is("deleted_at", null).order("starts_at"),
      );
      if (error) throw new Error(error.message);
      return data;
    }
    case "create_appointment": {
      const { data, error } = await s.from("appointments").insert({
        user_id,
        title: required(args.title),
        location: args.location ?? null,
        notes: args.notes ?? null,
        starts_at: required(args.starts_at),
        ends_at: args.ends_at ?? null,
        all_day: !!args.all_day,
        recurrence: (args.recurrence as string) ?? "none",
        recur_interval: Number(args.recur_interval ?? 1),
        byweekday: Array.isArray(args.byweekday) ? args.byweekday : [],
        is_private: !!args.is_private,
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_appointment":
    case "complete_appointment": {
      const id = required(args.id);
      const patch: any = {};
      if (tool === "complete_appointment") patch.done = true;
      for (const k of ["title","location","notes","starts_at","ends_at","all_day","recurrence","recur_interval","byweekday","is_private","done"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("appointments").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_appointment": {
      const { error } = await own(
        s.from("appointments").update({ deleted_at: new Date().toISOString() }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Full platform snapshot -----
    case "list_everything": {
      const includePrivate = !!args.include_private;
      const eqPriv = (q: any) => (includePrivate ? q : q.eq("is_private", false));
      const [pri, tsk, exp, paw, gro, app, vau, sub, prof] = await Promise.all([
        eqPriv(own(s.from("priorities").select("*").is("deleted_at", null))),
        eqPriv(own(s.from("tasks").select("*").is("deleted_at", null))),
        eqPriv(own(s.from("expenses").select("*").is("archived_at", null))),
        eqPriv(own(s.from("pawn_items").select("*").is("deleted_at", null))),
        eqPriv(own(s.from("grocery_items").select("*"))),
        eqPriv(own(s.from("appointments").select("*").is("deleted_at", null))),
        includePrivate ? own(s.from("vault_notes").select("id,title,updated_at").is("deleted_at", null)) : Promise.resolve({ data: [] }),
        own(s.from("subscriptions").select("plan,status,trial_ends_at,seat_role,family_id")),
        s.from("profiles").select("*").eq("user_id", user_id).maybeSingle(),
      ]);
      return {
        generated_at: new Date().toISOString(),
        profile: prof.data ?? null,
        priorities: pri.data ?? [],
        tasks: tsk.data ?? [],
        expenses: exp.data ?? [],
        pawn: paw.data ?? [],
        grocery: gro.data ?? [],
        appointments: app.data ?? [],
        vault_notes: vau.data ?? [],
        subscription: (sub.data ?? [])[0] ?? null,
      };
    }
    case "list_vault_notes": {
      const { data, error } = await own(s.from("vault_notes").select("*").is("deleted_at", null).order("updated_at", { ascending: false }));
      if (error) throw new Error(error.message);
      return data;
    }
    case "get_profile": {
      const { data, error } = await s.from("profiles").select("*").eq("user_id", user_id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_profile": {
      const patch: Record<string, unknown> = {};
      for (const k of ["full_name","preferred_name","email","phone","address","birthday","timezone","pronouns","notes"] as const) {
        if (args[k] !== undefined) patch[k] = args[k] === "" ? null : args[k];
      }
      const { data, error } = await s.from("profiles")
        .upsert({ user_id, ...patch }, { onConflict: "user_id" })
        .select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_vault_items": {
      const [pri, exp, paw, tsk, gro] = await Promise.all([
        own(s.from("priorities").select("*").eq("is_private", true)),
        own(s.from("expenses").select("*").eq("is_private", true)),
        own(s.from("pawn_items").select("*").eq("is_private", true)),
        own(s.from("tasks").select("*").eq("is_private", true)),
        own(s.from("grocery_items").select("*").eq("is_private", true)),
      ]);
      return { priorities: pri.data, expenses: exp.data, pawn: paw.data, tasks: tsk.data, grocery: gro.data };
    }

    // ----- Writes (priorities) -----
    case "create_priority": {
      const { data, error } = await s.from("priorities").insert({
        user_id, title: required(args.title), note: args.note ?? null,
        due_date: args.due_date ?? null, is_private: !!args.is_private,
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "complete_priority":
    case "update_priority": {
      const id = required(args.id);
      const patch: any = {};
      if (tool === "complete_priority") patch.done = true;
      for (const k of ["title", "note", "due_date", "done", "is_private"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("priorities").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_priority": {
      const { error } = await own(s.from("priorities").delete().eq("id", required(args.id)));
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Writes (tasks) -----
    case "create_task": {
      const { data, error } = await s.from("tasks").insert({
        user_id, title: required(args.title), area: (args.area as string) ?? "todo",
        due_date: args.due_date ?? null, is_private: !!args.is_private,
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "complete_task":
    case "update_task": {
      const id = required(args.id);
      const patch: any = {};
      if (tool === "complete_task") patch.done = true;
      for (const k of ["title", "area", "due_date", "done", "is_private"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("tasks").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_task": {
      const { error } = await own(s.from("tasks").delete().eq("id", required(args.id)));
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Writes (expenses) -----
    case "create_expense": {
      const { data, error } = await s.from("expenses").insert({
        user_id, name: required(args.name), amount: Number(args.amount ?? 0),
        category: args.category ?? null, due_date: args.due_date ?? null,
        is_private: !!args.is_private,
        payment_account_name: args.payment_account_name ?? null,
        payment_account_last4: args.payment_account_last4 ?? null,
        reimbursable: !!args.reimbursable,
        reimburse_from: args.reimburse_from ?? null,
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "mark_expense_paid": {
      const { error } = await own(s.from("expenses").update({ paid: args.paid !== false }).eq("id", required(args.id)));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "update_expense": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of ["name","amount","category","due_date","recurrence","paid","is_private","payment_account_name","payment_account_last4","reimbursable","reimburse_from"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      if (patch.reimbursable === false) { patch.submitted_at = null; patch.reimbursed_at = null; patch.reimburse_from = null; }
      const { error } = await own(s.from("expenses").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "set_expense_reimbursement": {
      const id = required(args.id);
      const stage = required(args.stage) as "pending" | "submitted" | "reimbursed";
      const now = new Date().toISOString();
      const patch: any =
        stage === "reimbursed"
          ? { reimbursable: true, reimbursed_at: now }
          : stage === "submitted"
            ? { reimbursable: true, submitted_at: now, reimbursed_at: null }
            : { reimbursable: true, submitted_at: null, reimbursed_at: null };
      if (args.reimburse_from !== undefined) patch.reimburse_from = args.reimburse_from;
      const { error } = await own(s.from("expenses").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true, stage };
    }
    case "delete_expense": {
      const { error } = await own(
        s.from("expenses").update({ archived_at: new Date().toISOString() }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Writes (pawn) -----
    case "create_pawn_item": {
      const { data, error } = await s.from("pawn_items").insert({
        user_id, item: required(args.item), amount: Number(args.amount ?? 0),
        deadline: args.deadline ?? null, is_private: !!args.is_private,
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_pawn_status": {
      const { error } = await own(
        s.from("pawn_items").update({ status: required(args.status) }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "update_pawn_item": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of ["item","amount","deadline","status","is_private"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("pawn_items").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_pawn_item": {
      const { error } = await own(
        s.from("pawn_items").update({ deleted_at: new Date().toISOString() }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Writes (grocery) -----
    case "add_grocery_item": {
      const { data, error } = await s.from("grocery_items").insert({
        user_id, name: required(args.name), qty: Number(args.qty ?? 1),
        category: args.category ?? "Other", is_private: !!args.is_private,
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "mark_grocery_bought": {
      const { error } = await own(
        s.from("grocery_items").update({
          checked: true, checked_at: new Date().toISOString(),
        }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "update_grocery_item": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of ["name","qty","unit","category","note","aisle","est_price","checked","is_private"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("grocery_items").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "remove_grocery_item": {
      const { error } = await own(s.from("grocery_items").delete().eq("id", required(args.id)));
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Scheduling -----
    case "schedule_item": {
      const kind = required(args.kind) as "priorities" | "tasks" | "expenses" | "pawn_items";
      const id = required(args.id);
      const date = required(args.date);
      const column = kind === "pawn_items" ? "deadline" : "due_date";
      const { error } = await own((s.from(kind) as any).update({ [column]: date }).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Vault notes -----
    case "add_vault_note": {
      const { data, error } = await s.from("vault_notes").insert({
        user_id, title: (args.title as string) ?? "", body: (args.body as string) ?? "",
      }).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_vault_note": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of ["title","body"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("vault_notes").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_vault_note": {
      const { error } = await own(
        s.from("vault_notes").update({ deleted_at: new Date().toISOString() }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "set_item_private": {
      const kind = required(args.kind) as "priorities" | "tasks" | "expenses" | "pawn_items" | "grocery_items";
      const { error } = await own(
        (s.from(kind) as any).update({ is_private: !!args.is_private }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Admin (gated by has_role) -----
    case "admin_list_users":
    case "admin_grant_role":
    case "admin_revoke_role":
    case "admin_resolve_message":
    case "admin_list_audit":
    case "admin_override_subscription":
    case "admin_end_trial":
    case "admin_overview":
    case "admin_list_families":
    case "admin_list_messages": {
      const { data: isAdmin } = await s.rpc("has_role", { _user_id: user_id, _role: "admin" });
      if (!isAdmin) throw new Error("Forbidden — admin only");
      return runAdmin(s, tool, user_id, args);
    }

    default:
      throw new Error(`Unknown tool: ${tool}`);
  }
}

async function runAdmin(s: Admin, tool: string, actor: string, args: Record<string, any>) {
  switch (tool) {
    case "admin_overview": {
      const { data, error } = await s.rpc("admin_overview");
      if (error) throw new Error(error.message);
      return data;
    }
    case "admin_list_users": {
      const { data, error } = await s.rpc("admin_list_users", {
        _limit: Number(args.limit ?? 50),
        _search: (args.search as string) ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    }
    case "admin_list_audit": {
      const { data, error } = await s.rpc("admin_list_audit", { _limit: Number(args.limit ?? 50) });
      if (error) throw new Error(error.message);
      return data;
    }
    case "admin_list_families": {
      const { data, error } = await s.rpc("admin_list_families");
      if (error) throw new Error(error.message);
      return data;
    }
    case "admin_list_messages": {
      const { data, error } = await s.rpc("admin_list_messages", { _only_open: args.only_open !== false });
      if (error) throw new Error(error.message);
      return data;
    }
    case "admin_grant_role": {
      const { error } = await s.from("user_roles").upsert(
        { user_id: required(args.user_id), role: required(args.role) },
        { onConflict: "user_id,role" },
      );
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor, action: "grant_role", target_user: args.user_id,
        details: { role: args.role, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_revoke_role": {
      const { error } = await s.from("user_roles").delete()
        .eq("user_id", required(args.user_id)).eq("role", required(args.role));
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor, action: "revoke_role", target_user: args.user_id,
        details: { role: args.role, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_resolve_message": {
      const id = required(args.id);
      const resolved = args.resolved !== false;
      const { error } = await s.from("contact_messages")
        .update({ resolved_at: resolved ? new Date().toISOString() : null }).eq("id", id);
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor, action: "resolve_message", target_user: null,
        details: { message_id: id, resolved, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_override_subscription": {
      const user = required(args.user_id);
      const { error } = await s.from("subscriptions").upsert({
        user_id: user,
        plan: required(args.plan),
        status: required(args.status),
        trial_ends_at: args.trial_ends_at ?? null,
      });
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor, action: "override_subscription", target_user: user,
        details: { plan: args.plan, status: args.status, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_end_trial": {
      const user = required(args.user_id);
      const { error } = await s.from("subscriptions").update({
        status: "expired", trial_ends_at: new Date().toISOString(),
      }).eq("user_id", user).eq("status", "trialing");
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor, action: "end_trial", target_user: user, details: { via: "voice_agent" },
      });
      return { ok: true };
    }
    default:
      throw new Error(`Unknown admin tool: ${tool}`);
  }
}

function required<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("Missing required argument");
  return v;
}