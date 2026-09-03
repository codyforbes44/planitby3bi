import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";
import {
  AmbiguousDocumentError,
  hasClearWinner,
  rankDocuments,
  formatDocDate,
  shortSummary,
} from "@/lib/document-match";

/**
 * ElevenLabs agent tool webhook.
 *
 * Two authentication paths, both required to identify the acting user:
 *
 * 1. Agent path — header `x-tool-bearer: <ELEVENLABS_TOOL_SECRET>` plus a
 *    `session_token` in the body. The token is minted server-side for the
 *    signed-in user when the voice bubble starts a call, so the shared bearer
 *    alone can never act on someone's data. `user_id` in the body is ignored.
 *
 * 2. Trusted path — `x-tool-signature` = HMAC-SHA256 over
 *    `<x-tool-timestamp>.<raw body>` keyed with AGENT_SYNC_ADMIN_TOKEN, with a
 *    timestamp inside a 5-minute window (replay protection). Only this path,
 *    used by our own test harness, may name an explicit `user_id`.
 *
 * The dispatcher then uses the service-role client scoped to that user id,
 * and returns a compact JSON result the agent can read back.
 */

const ENVELOPE = z.object({
  tool: z.string().min(1),
  user_id: z.string().uuid().optional().nullable(),
  session_token: z.string().min(16).optional().nullable(),
  args: z.record(z.string(), z.any()).optional().default({}),
  conversation_id: z.string().optional().nullable(),
  /**
   * Channel the call originates from. "slack" is a trusted server-to-server
   * call from Jessica's Slack brain: the acting user is known, but the session
   * is never treated as vault-unlocked and channel-blocked tools are refused.
   */
  channel: z.enum(["voice", "slack"]).optional().nullable(),
});

type Envelope = z.infer<typeof ENVELOPE> & { user_id: string };

const SKEW_SECONDS = 300;

function verifySignature(
  body: string,
  header: string | null,
  timestamp: string | null,
  secret: string,
): boolean {
  if (!header || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const skew = Math.abs(Date.now() / 1000 - ts);
  if (skew > SKEW_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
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
      POST: async ({ request }) => {
        const bearerSecret = process.env.ELEVENLABS_TOOL_SECRET;
        const trustedSecret = process.env.AGENT_SYNC_ADMIN_TOKEN ?? bearerSecret;
        if (!bearerSecret) return json({ error: "tool secret missing" }, 500);

        const raw = await request.text();
        const sig = request.headers.get("x-tool-signature");
        const ts = request.headers.get("x-tool-timestamp");
        const bearer = request.headers.get("x-tool-bearer");
        const trusted = !!trustedSecret && verifySignature(raw, sig, ts, trustedSecret);
        const viaAgent = verifyBearer(bearer, bearerSecret);
        if (!trusted && !viaAgent) {
          return json({ error: "invalid signature" }, 401);
        }

        let parsed: z.infer<typeof ENVELOPE>;
        try {
          parsed = ENVELOPE.parse(JSON.parse(raw));
        } catch (e) {
          return json({ error: "invalid body", detail: String(e) }, 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const conversation_id =
          parsed.conversation_id ?? request.headers.get("x-conversation-id") ?? null;

        // ---- Resolve the acting user ----
        let userId: string | null = null;
        let vaultUnlocked = false;
        if (parsed.session_token) {
          const resolved = await resolveSession(supabaseAdmin, parsed.session_token);
          if (!resolved) {
            return json({
              ok: false,
              code: "session_expired",
              error: "Voice session expired or not found",
              hint: "Ask the user to start a new voice session from the app.",
            });
          }
          userId = resolved.user_id;
          vaultUnlocked = resolved.vault_unlocked;
        } else if (trusted && parsed.user_id) {
          userId = parsed.user_id;
          // Trusted harness path is fully unlocked; Slack never is.
          vaultUnlocked = parsed.channel !== "slack";
        } else if (viaAgent && conversation_id) {
          // Telephony path: no WebRTC session exists on a Twilio call. Identify
          // the human by the phone number ElevenLabs reports for the call and
          // match it to a plan.It profile. The body's user_id is ignored here.
          const phone = await phoneFromConversation(conversation_id);
          const matched = phone ? await userIdByPhone(supabaseAdmin, phone) : null;
          if (matched) {
            userId = matched;
            vaultUnlocked = false;
          }
        }

        if (!userId) {
          return json({
            ok: false,
            code: "missing_session",
            error: "session_token is required",
            hint: "Pass the session_token dynamic variable on every tool call.",
          });
        }

        const payload: Envelope = { ...parsed, user_id: userId };

        // ---- Per-user rate limit ----
        if (await rateLimited(supabaseAdmin, userId)) {
          return json({
            ok: false,
            code: "rate_limited",
            error: "Too many tool calls in the last minute",
            hint: "Wait a few seconds, then retry the single most important action.",
          });
        }

        const started = Date.now();
        try {
          if (parsed.channel === "slack") {
            const { SLACK_BLOCKED_TOOLS } = await import("@/lib/agent-catalog");
            if (SLACK_BLOCKED_TOOLS.has(payload.tool)) {
              return json({
                ok: false,
                code: "channel_blocked",
                error: `${payload.tool} is not available over Slack`,
                hint: "Tell the user this has to happen in the app or by voice with the vault unlocked.",
              });
            }
          }
          if (PRIVATE_TOOLS.has(payload.tool) || payload.args?.include_private === true) {
            if (!vaultUnlocked) throw new Error("Vault locked — private access is not unlocked");
          }
          const result = await dispatch(supabaseAdmin, payload);
          void logCall(supabaseAdmin, payload, conversation_id, Date.now() - started, true);
          return json({ ok: true, result });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          const code = classifyError(message);
          const hint = hintFor(code, message);
          void logCall(
            supabaseAdmin,
            payload,
            conversation_id,
            Date.now() - started,
            false,
            code,
            message,
          );
          // Ambiguous document references are answerable: hand the agent the
          // ranked candidate list (title, date, short summary) so it can ask
          // the user to pick instead of guessing or dead-ending.
          const carriesPayload =
            e && typeof e === "object" && "payload" in (e as any) && (e as any).payload?.code;
          if (carriesPayload && !(e instanceof AmbiguousDocumentError)) {
            return json(
              { ok: false, error: message, hint, ...(e as any).payload },
              200,
            );
          }
          if (e instanceof AmbiguousDocumentError) {
            return json(
              { ok: false, code: "needs_choice", error: message, hint, ...e.payload },
              200,
            );
          }
          return json({ ok: false, code, error: message, hint }, 200);
        }
      },
    },
  },
});

/** Tools that read or write private/vault content. */
const PRIVATE_TOOLS = new Set<string>([
  "list_vault_notes",
  "list_vault_items",
  "read_vault_note",
  "add_vault_note",
  "update_vault_note",
  "delete_vault_note",
]);

async function resolveSession(
  s: any,
  token: string,
): Promise<{ user_id: string; vault_unlocked: boolean } | null> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const { data, error } = await s.rpc("resolve_voice_session", { _token_hash: hash });
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.user_id) return null;
  return { user_id: row.user_id, vault_unlocked: !!row.vault_unlocked };
}

/** E.164-ish normalization: digits only, with a US "1" prefix assumed. */
function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D+/g, "");
  if (digits.length < 10) return null;
  const ten = digits.slice(-10);
  return `+1${ten}`;
}

/**
 * Ask ElevenLabs who is on the line for this conversation. Returns the
 * external (human) number in E.164, or null when the conversation is not a
 * phone call or cannot be read.
 */
async function phoneFromConversation(conversationId: string): Promise<string | null> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversations/${encodeURIComponent(conversationId)}`,
      { headers: { "xi-api-key": key } },
    );
    if (!res.ok) {
      console.error(`[agent-tools] conversation lookup failed [${res.status}]`);
      return null;
    }
    const body = (await res.json()) as any;
    const external = body?.metadata?.phone_call?.external_number;
    return typeof external === "string" ? normalizePhone(external) : null;
  } catch (e) {
    console.error("[agent-tools] conversation lookup error", e);
    return null;
  }
}

/** Find the plan.It user whose profile phone matches this E.164 number. */
async function userIdByPhone(s: any, e164: string): Promise<string | null> {
  const ten = e164.slice(-10);
  const { data, error } = await s
    .from("profiles")
    .select("user_id, phone")
    .not("phone", "is", null)
    .limit(500);
  if (error || !Array.isArray(data)) return null;
  const hit = data.find((r: any) => normalizePhone(String(r.phone ?? ""))?.slice(-10) === ten);
  return hit?.user_id ?? null;
}


const RATE_LIMIT_PER_MIN = 60;
async function rateLimited(s: any, userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await s
    .from("voice_tool_calls")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  return (count ?? 0) >= RATE_LIMIT_PER_MIN;
}

function classifyError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("forbidden") || m.includes("admin only")) return "forbidden";
  if (m.includes("vault locked")) return "vault_locked";
  if (m.includes("missing required")) return "missing_argument";
  if (m.includes("unknown tool")) return "unknown_tool";
  if (m.includes("unknown admin")) return "unknown_tool";
  if (m.includes("invalid input syntax for type uuid")) return "invalid_uuid";
  if (
    m.includes("invalid input syntax for type date") ||
    m.includes("invalid input syntax for type timestamp")
  )
    return "invalid_date";
  if (m.includes("violates row-level security")) return "rls_denied";
  if (m.includes("violates foreign key")) return "fk_violation";
  if (m.includes("violates not-null")) return "missing_argument";
  return "internal_error";
}

function hintFor(code: string, _msg: string): string | undefined {
  switch (code) {
    case "forbidden":
      return "This tool requires admin access.";
    case "vault_locked":
      return "Ask the user to unlock the vault on screen, then call unlock_private_access before retrying.";
    case "missing_argument":
      return "Re-check the tool's required arguments and call again with the missing field.";
    case "unknown_tool":
      return "Pick a tool from the registered list — names are case-sensitive.";
    case "invalid_uuid":
      return "Pass the id returned from a previous list_* call — do not invent ids.";
    case "invalid_date":
      return "Use ISO 8601: dates as YYYY-MM-DD, timestamps as YYYY-MM-DDTHH:MM:SSZ.";
    case "rls_denied":
      return "The user does not own this row. Verify the id belongs to this user.";
    default:
      return undefined;
  }
}

async function logCall(
  s: any,
  payload: Envelope,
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
  } catch {
    /* never block the response on logging */
  }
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
    headers: { "Content-Type": "application/json" },
  });
}

// ---------- Dispatcher ----------
type Admin = Awaited<ReturnType<typeof loadAdmin>>;

const TEXT_MIMES = /^(text\/|application\/(json|csv|xml))/i;

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

/**
 * Extract / answer questions about a stored document using the Lovable AI
 * Gateway. PDFs go through as file blocks, images as image_url blocks, plain
 * text is inlined. Office formats are not inline-readable by chat models.
 */
async function readFileWithAi(input: {
  bytes: Uint8Array;
  mime: string;
  fileName: string;
  question: string;
}): Promise<string> {
  const { bytes, mime, fileName, question } = input;
  if (!bytes.length) throw new Error("document file is empty");

  let content: any[];
  if (TEXT_MIMES.test(mime)) {
    const text = new TextDecoder().decode(bytes).slice(0, 120_000);
    content = [{ type: "text", text: `${question}\n\n--- ${fileName} ---\n${text}` }];
  } else if (mime.startsWith("image/")) {
    content = [
      { type: "text", text: question },
      {
        type: "image_url",
        image_url: { url: `data:${mime};base64,${toBase64(bytes)}` },
      },
    ];
  } else if (mime === "application/pdf") {
    content = [
      { type: "text", text: question },
      {
        type: "file",
        file: { filename: fileName, file_data: `data:${mime};base64,${toBase64(bytes)}` },
      },
    ];
  } else {
    throw new Error(
      `This file type (${mime}) can't be read aloud. Only PDFs, images, and plain-text files can be analysed — use get_document_link so the user can open it.`,
    );
  }

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("AI is not configured");
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey },
    body: JSON.stringify({
      model: "google/gemini-3.6-flash",
      messages: [
        {
          role: "system",
          content:
            "You read the user's stored documents and answer in plain, spoken-friendly language. Be specific about amounts, dates and required actions. Keep it under 150 words unless asked for detail. If the answer is not in the document, say so.",
        },
        { role: "user", content },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AI document read failed [${res.status}]: ${body.slice(0, 500)}`);
  }
  const out: any = await res.json();
  const answer = out?.choices?.[0]?.message?.content;
  if (!answer) throw new Error("AI returned no content for this document");
  return typeof answer === "string" ? answer : JSON.stringify(answer);
}

async function loadAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function dispatch(s: Admin, { tool, user_id, args }: Envelope) {
  const own = (q: any) => q.eq("user_id", user_id);

  switch (tool) {
    // ----- Reads -----
    case "list_priorities": {
      const { data, error } = await own(
        s
          .from("priorities")
          .select("*")
          .is("deleted_at", null)
          .eq("is_private", false)
          .order("position"),
      );
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_tasks": {
      const area = (args.area as string | undefined) ?? null;
      let q = own(
        s
          .from("tasks")
          .select("*")
          .is("deleted_at", null)
          .eq("is_private", false)
          .eq("done", false)
          .order("created_at"),
      );
      if (area) q = q.eq("area", area);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_expenses": {
      let q = own(
        s
          .from("expenses")
          .select("*")
          .is("archived_at", null)
          .eq("is_private", false)
          .order("due_date", { nullsFirst: false }),
      );
      const stage = args.reimbursement_status as string | undefined;
      if (args.reimbursable_only === true || stage) q = q.eq("reimbursable", true);
      if (stage === "pending") q = q.is("submitted_at", null).is("reimbursed_at", null);
      if (stage === "submitted") q = q.not("submitted_at", "is", null).is("reimbursed_at", null);
      if (stage === "reimbursed") q = q.not("reimbursed_at", "is", null);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []).map((r: any) => ({
        ...r,
        reimbursement_status: r.reimbursed_at
          ? "reimbursed"
          : r.submitted_at
            ? "submitted"
            : r.reimbursable
              ? "pending"
              : "not_reimbursable",
      }));
    }
    case "list_grocery": {
      const { data, error } = await own(
        s
          .from("grocery_items")
          .select("*")
          .eq("is_private", false)
          .eq("checked", false)
          .order("position"),
      );
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_calendar": {
      const from = (args.from as string) ?? new Date().toISOString().slice(0, 10);
      const to =
        (args.to as string) ?? new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
      const [t, e, a] = await Promise.all([
        own(
          s
            .from("tasks")
            .select("id,title,area,due_date")
            .is("deleted_at", null)
            .eq("is_private", false)
            .gte("due_date", from)
            .lte("due_date", to),
        ),
        own(
          s
            .from("expenses")
            .select("id,name,amount,due_date")
            .is("archived_at", null)
            .eq("is_private", false)
            .gte("due_date", from)
            .lte("due_date", to),
        ),
        own(
          s
            .from("appointments")
            .select("id,title,location,starts_at,ends_at,all_day,recurrence")
            .eq("is_private", false)
            .is("deleted_at", null)
            .gte("starts_at", `${from}T00:00:00Z`)
            .lte("starts_at", `${to}T23:59:59Z`),
        ),
      ]);
      return {
        tasks: t.data ?? [],
        expenses: e.data ?? [],
        appointments: a.data ?? [],
      };
    }

    // ----- Appointments -----
    case "list_appointments": {
      const { data, error } = await own(
        s
          .from("appointments")
          .select("*")
          .eq("is_private", false)
          .is("deleted_at", null)
          .order("starts_at"),
      );
      if (error) throw new Error(error.message);
      return data;
    }
    case "create_appointment": {
      const dupe = await recentDuplicate(s, user_id, "appointments", "title", required(args.title));
      if (dupe) return dupe;
      const { data, error } = await s
        .from("appointments")
        .insert({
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
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_appointment":
    case "complete_appointment": {
      const id = required(args.id);
      const patch: any = {};
      if (tool === "complete_appointment") patch.done = true;
      for (const k of [
        "title",
        "location",
        "notes",
        "starts_at",
        "ends_at",
        "all_day",
        "recurrence",
        "recur_interval",
        "byweekday",
        "is_private",
        "done",
      ] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("appointments").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_appointment": {
      const { error } = await own(
        s
          .from("appointments")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Full platform snapshot -----
    case "list_everything": {
      const includePrivate = !!args.include_private;
      const eqPriv = (q: any) => (includePrivate ? q : q.eq("is_private", false));
      const CAP = 100;
      const [pri, tsk, exp, gro, app, vau, sub, prof, cal, con] = await Promise.all([
        eqPriv(
          own(
            s
              .from("priorities")
              .select("id,title,note,due_date,done,recurrence,is_private")
              .is("deleted_at", null)
              .order("position")
              .limit(CAP),
          ),
        ),
        eqPriv(
          own(
            s
              .from("tasks")
              .select("id,title,area,due_date,done,recurrence,is_private")
              .is("deleted_at", null)
              .eq("done", false)
              .order("created_at")
              .limit(CAP),
          ),
        ),
        eqPriv(
          own(
            s
              .from("expenses")
              .select(
                "id,name,amount,category,due_date,paid,recurrence,reimbursable,reimburse_from,submitted_at,reimbursed_at,is_private",
              )
              .is("archived_at", null)
              .order("due_date", { nullsFirst: false })
              .limit(CAP),
          ),
        ),
        eqPriv(
          own(
            s
              .from("grocery_items")
              .select("id,name,qty,unit,category,checked,is_private")
              .eq("checked", false)
              .order("position")
              .limit(CAP),
          ),
        ),
        eqPriv(
          own(
            s
              .from("appointments")
              .select("id,title,location,starts_at,ends_at,all_day,recurrence,done,is_private")
              .is("deleted_at", null)
              .order("starts_at")
              .limit(CAP),
          ),
        ),
        includePrivate
          ? own(
              s.from("vault_notes").select("id,title,updated_at").is("deleted_at", null).limit(CAP),
            )
          : Promise.resolve({ data: [] }),
        own(s.from("subscriptions").select("plan,status,trial_ends_at,seat_role,family_id")),
        s
          .from("profiles")
          .select("full_name,preferred_name,email,phone,timezone,pronouns")
          .eq("user_id", user_id)
          .maybeSingle(),
        eqPriv(
          own(
            s
              .from("calls")
              .select(
                "id,contact_name,phone,purpose,scheduled_at,status,is_agent_call,placed_at,notes",
              )
              .order("scheduled_at", { nullsFirst: false })
              .limit(CAP),
          ),
        ),
        eqPriv(
          own(
            s
              .from("contacts")
              .select("id,name,phone,label,favorite,notes")
              .is("deleted_at", null)
              .order("name")
              .limit(CAP),
          ),
        ),
      ]);
      return {
        generated_at: new Date().toISOString(),
        profile: prof.data ?? null,
        priorities: pri.data ?? [],
        tasks: tsk.data ?? [],
        expenses: exp.data ?? [],
        grocery: gro.data ?? [],
        appointments: app.data ?? [],
        vault_notes: vau.data ?? [],
        calls: cal.data ?? [],
        contacts: con.data ?? [],
        subscription: (sub.data ?? [])[0] ?? null,
      };
    }
    case "list_vault_notes": {
      // (documents tools live just below)
      // Titles only — bodies require read_vault_note, which is gated too.
      const { data, error } = await own(
        s
          .from("vault_notes")
          .select("id,title,updated_at")
          .is("deleted_at", null)
          .order("updated_at", { ascending: false }),
      );
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_documents": {
      let q = s
        .from("documents")
        .select(
          "id,title,description,category,file_name,file_size,mime_type,doc_date,is_private,created_at,summary,summarized_at",
        )
        .is("deleted_at", null)
        .eq("is_private", false)
        .order("created_at", { ascending: false });
      if (args.category) q = q.eq("category", String(args.category));
      const { data, error } = await own(q);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as any[];
      const term = args.search ? String(args.search) : "";
      // Ranked, speakable rows: best title matches first with date + snippet so
      // the agent can offer the top options instead of a raw dump.
      const picked = term ? rankDocuments(rows, term, 8) : rows;
      return picked.map((d: any) => ({
        ...d,
        date: formatDocDate(d),
        short_summary: shortSummary(d),
      }));
    }
    case "summarize_document": {
      const { data: row, error } = await own(
        s
          .from("documents")
          .select("id,title,file_name,mime_type,storage_path,summary,summary_json,summarized_at,summary_version")
          .is("deleted_at", null)
          .eq("is_private", false)
          .eq("id", required(args.id)),
      ).maybeSingle();
      if (error) throw new Error(error.message);
      if (!row) throw new Error("document not found");

      const existing = (row as any).summary_json as any;
      if (existing?.summary && args.force !== true) {
        return {
          id: row.id,
          title: row.title,
          from_cache: true,
          summary: (row as any).summary,
          details: existing,
        };
      }

      const { generateDocumentSummary, summaryToText, SUMMARY_MODEL } = await import(
        "@/lib/document-summary.server"
      );
      const { data: blob, error: dErr } = await s.storage
        .from("documents")
        .download(row.storage_path);
      if (dErr || !blob) throw new Error(dErr?.message ?? "could not download document");
      const summary = await generateDocumentSummary({
        bytes: new Uint8Array(await blob.arrayBuffer()),
        mime: row.mime_type ?? "application/octet-stream",
        fileName: row.file_name,
        title: row.title,
      });
      const text = summaryToText(summary);
      const version = (((row as any).summary_version as number) ?? 0) + 1;
      await s
        .from("documents")
        .update({
          summary: text,
          summary_json: JSON.parse(JSON.stringify(summary)),
          summary_model: SUMMARY_MODEL,
          summary_error: null,
          summary_version: version,
          summarized_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      // Keep every digest so older versions stay comparable.
      await s.from("document_summary_versions").insert({
        user_id,
        document_id: row.id,
        version,
        summary: text,
        summary_json: JSON.parse(JSON.stringify(summary)),
        summary_model: SUMMARY_MODEL,
      });
      const reminders = await storeActionables(s, user_id, row.id, row.title, summary, version);
      return {
        id: row.id,
        title: row.title,
        from_cache: false,
        version,
        summary: text,
        details: summary,
        reminders_found: reminders,
      };
    }
    case "list_document_reminders": {
      let q = s
        .from("document_actionables")
        .select("id,document_id,kind,title,detail,due_date,due_time,lead_days,status,appointment_id")
        .order("due_date", { ascending: true, nullsFirst: false });
      if (args.document_id) q = q.eq("document_id", String(args.document_id));
      const status = args.status ? String(args.status) : "pending";
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await own(q);
      if (error) throw new Error(error.message);
      return data;
    }
    case "extract_document_reminders": {
      const { data: row, error } = await own(
        s
          .from("documents")
          .select("id,title,summary_json,summary_version")
          .is("deleted_at", null)
          .eq("is_private", false)
          .eq("id", required(args.document_id ?? args.id)),
      ).maybeSingle();
      if (error) throw new Error(error.message);
      if (!row) throw new Error("document not found");
      if (!(row as any).summary_json) {
        throw new Error("This document has no digest yet — call summarize_document first.");
      }
      const count = await storeActionables(
        s, user_id, row.id, row.title, (row as any).summary_json,
        ((row as any).summary_version as number) ?? 1,
      );
      return { id: row.id, title: row.title, reminders_found: count };
    }
    case "confirm_document_reminder": {
      const { data: a, error } = await own(
        s
          .from("document_actionables")
          .select("*, documents(title)")
          .eq("id", required(args.id)),
      ).maybeSingle();
      if (error) throw new Error(error.message);
      if (!a) throw new Error("reminder not found");
      const date = args.due_date ? String(args.due_date) : (a as any).due_date;
      if (!date) throw new Error("This reminder has no date — ask the user which date to use.");
      const base = new Date(`${date}T00:00:00Z`);
      const lead = Number((a as any).lead_days ?? 0);
      if (lead > 0 && args.use_lead_days !== false) base.setUTCDate(base.getUTCDate() - lead);
      const day = base.toISOString().slice(0, 10);
      const time = (a as any).due_time as string | null;
      const startsAt = time
        ? new Date(`${day}T${String(time).padStart(5, "0")}:00Z`).toISOString()
        : `${day}T09:00:00.000Z`;
      const { data: appt, error: iErr } = await s
        .from("appointments")
        .insert({
          user_id,
          title: (a as any).title,
          notes: [(a as any).detail, `From document: ${(a as any).documents?.title ?? "document"}`]
            .filter(Boolean)
            .join("\n"),
          starts_at: startsAt,
          all_day: !time,
          recurrence: "none",
          is_private: false,
        })
        .select("id")
        .single();
      if (iErr) throw new Error(iErr.message);
      let googleSynced = false;
      try {
        const { syncAppointmentToGoogle } = await import("@/lib/google-calendar.server");
        googleSynced = !!(await syncAppointmentToGoogle(user_id, appt.id));
      } catch {
        /* calendar sync is best-effort */
      }
      await s
        .from("document_actionables")
        .update({ status: "confirmed", appointment_id: appt.id, due_date: date })
        .eq("id", (a as any).id);
      await s.from("document_links").insert({
        user_id,
        document_id: (a as any).document_id,
        entity_type: "appointments",
        entity_id: appt.id,
      });
      return {
        ok: true,
        appointment_id: appt.id,
        title: (a as any).title,
        starts_at: startsAt,
        google_synced: googleSynced,
      };
    }
    case "dismiss_document_reminder": {
      const { error } = await own(
        s
          .from("document_actionables")
          .update({ status: args.restore === true ? "pending" : "dismissed" })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "list_document_summary_versions": {
      const { data, error } = await own(
        s
          .from("document_summary_versions")
          .select("version,summary,summary_model,created_at")
          .eq("document_id", required(args.document_id ?? args.id))
          .order("version", { ascending: false }),
      );
      if (error) throw new Error(error.message);
      return data;
    }
    case "get_document_link": {
      const { data: row, error } = await own(
        s
          .from("documents")
          .select("id,title,file_name,storage_path")
          .eq("is_private", false)
          .eq("id", required(args.id)),
      ).maybeSingle();
      if (error) throw new Error(error.message);
      if (!row) throw new Error("document not found");
      const { data: signed, error: sErr } = await s.storage
        .from("documents")
        .createSignedUrl(row.storage_path, 600);
      if (sErr) throw new Error(sErr.message);
      return {
        id: row.id,
        title: row.title,
        file_name: row.file_name,
        url: signed.signedUrl,
        expires_in_seconds: 600,
      };
    }
    case "read_document": {
      const { data: row, error } = await own(
        s
          .from("documents")
          .select("id,title,file_name,mime_type,storage_path,summary,summary_json,summarized_at")
          .is("deleted_at", null)
          .eq("is_private", false)
          .eq("id", required(args.id)),
      ).maybeSingle();
      if (error) throw new Error(error.message);
      if (!row) throw new Error("document not found");

      const question =
        typeof args.question === "string" && args.question.trim()
          ? args.question.trim()
          : null;
      const {
        generateDocumentSummary,
        summaryToText,
        answerFromSummary,
        SUMMARY_MODEL,
      } = await import("@/lib/document-summary.server");

      // Fast path: answer from the cached structured digest.
      const cached = (row as any).summary_json as any;
      if (cached?.summary && args.fresh !== true) {
        if (!question) {
          return {
            id: row.id,
            title: row.title,
            file_name: row.file_name,
            from_cache: true,
            summary: (row as any).summary,
            details: cached,
          };
        }
        const quick = await answerFromSummary({
          question,
          title: row.title,
          summary: cached,
        });
        if (quick && !/NOT_IN_SUMMARY/i.test(quick)) {
          return {
            id: row.id,
            title: row.title,
            file_name: row.file_name,
            question,
            answer: quick,
            from_cache: true,
          };
        }
      }

      const { data: blob, error: dErr } = await s.storage
        .from("documents")
        .download(row.storage_path);
      if (dErr || !blob) throw new Error(dErr?.message ?? "could not download document");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const mime = row.mime_type ?? "application/octet-stream";

      // No usable digest yet (or the question needs the raw file): build and
      // cache the structured summary, then answer from it.
      const fresh = await generateDocumentSummary({
        bytes,
        mime,
        fileName: row.file_name,
        title: row.title,
      });
      const freshText = summaryToText(fresh);
      await s
        .from("documents")
        .update({
          summary: freshText,
          summary_json: JSON.parse(JSON.stringify(fresh)),
          summary_model: SUMMARY_MODEL,
          summary_error: null,
          summarized_at: new Date().toISOString(),
        })
        .eq("id", row.id);

      if (!question) {
        return {
          id: row.id,
          title: row.title,
          file_name: row.file_name,
          mime_type: mime,
          from_cache: false,
          summary: freshText,
          details: fresh,
        };
      }
      const answer = await readFileWithAi({
        bytes,
        mime,
        fileName: row.file_name,
        question,
      });
      return {
        id: row.id,
        title: row.title,
        file_name: row.file_name,
        mime_type: mime,
        question,
        answer,
        summary: freshText,
        from_cache: false,
      };
    }
    // ----- Document attachments (link a file to any item, or to a call) -----
    case "attach_document": {
      const kind = requireLinkKind(args.kind);
      const entity_id = String(required(args.id ?? args.entity_id));
      const doc = await resolveDocument(s, own, args);
      await assertOwnsEntity(s, own, kind, entity_id);
      const { data, error } = await s
        .from("document_links")
        .upsert(
          { user_id, document_id: doc.id, entity_type: kind, entity_id },
          { onConflict: "document_id,entity_type,entity_id" },
        )
        .select()
        .single();
      if (error) throw new Error(error.message);
      if (kind === "expenses") {
        await own(s.from("documents").update({ expense_id: entity_id }).eq("id", doc.id));
      }
      return {
        ok: true,
        link: data,
        document: { id: doc.id, title: doc.title, file_name: doc.file_name },
        attached_to: { kind, id: entity_id },
      };
    }
    case "detach_document": {
      const kind = requireLinkKind(args.kind);
      const entity_id = String(required(args.id ?? args.entity_id));
      const doc = await resolveDocument(s, own, args);
      const { error } = await own(
        s
          .from("document_links")
          .delete()
          .eq("document_id", doc.id)
          .eq("entity_type", kind)
          .eq("entity_id", entity_id),
      );
      if (error) throw new Error(error.message);
      if (kind === "expenses") {
        await own(s.from("documents").update({ expense_id: null }).eq("id", doc.id));
      }
      return { ok: true, detached: { document_id: doc.id, kind, id: entity_id } };
    }
    case "list_attached_documents": {
      const kind = requireLinkKind(args.kind);
      const entity_id = String(required(args.id ?? args.entity_id));
      const { data, error } = await own(
        s
          .from("document_links")
          .select("id,document_id,entity_type,entity_id,created_at")
          .eq("entity_type", kind)
          .eq("entity_id", entity_id),
      );
      if (error) throw new Error(error.message);
      const ids = (data ?? []).map((r: any) => r.document_id);
      if (!ids.length) return [];
      const { data: docs } = await own(
        s
          .from("documents")
          .select("id,title,file_name,category,mime_type,doc_date")
          .is("deleted_at", null)
          .eq("is_private", false)
          .in("id", ids),
      );
      return docs ?? [];
    }
    case "read_vault_note": {
      // (see read_document above for file content extraction)
      const { data, error } = await own(
        s
          .from("vault_notes")
          .select("id,title,body,updated_at")
          .is("deleted_at", null)
          .eq("id", required(args.id)),
      ).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    case "get_profile": {
      const { data, error } = await s
        .from("profiles")
        .select("*")
        .eq("user_id", user_id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }

    // ----- Phone calls (call list + real outbound telephony) -----
    case "list_calls": {
      let q = own(
        s
          .from("calls")
          .select("*")
          .eq("is_private", false)
          .order("scheduled_at", { nullsFirst: false }),
      );
      if (args.status) q = q.eq("status", String(args.status));
      else if (args.open_only !== false) q = q.in("status", ["pending", "follow_up", "scheduled"]);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data;
    }
    case "create_call": {
      const contact_name = String(required(args.contact_name));
      const dupe = await recentDuplicate(s, user_id, "calls", "contact_name", contact_name);
      if (dupe) return dupe;
      const { data, error } = await s
        .from("calls")
        .insert({
          user_id,
          contact_name,
          phone: args.phone ?? null,
          purpose: args.purpose ?? null,
          scheduled_at: args.scheduled_at ?? null,
          status: (args.status as string) ?? "pending",
          is_private: args.is_private === true,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_call": {
      const id = required(args.id);
      const patch: Record<string, unknown> = {};
      for (const k of [
        "contact_name",
        "phone",
        "purpose",
        "scheduled_at",
        "status",
        "disposition",
        "follow_up_at",
        "is_private",
      ] as const) {
        if (args[k] !== undefined) patch[k] = args[k] === "" ? null : args[k];
      }
      const { data, error } = await own(
        s
          .from("calls")
          .update(patch as any)
          .eq("id", id),
      )
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "complete_call": {
      const id = required(args.id);
      const { data, error } = await own(
        s
          .from("calls")
          .update({
            status: "completed",
            disposition: args.disposition ?? null,
            // Settling the item stops the automatic callback loop.
            resolved: true,
            callback_at: null,
          })
          .eq("id", id),
      )
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "delete_call": {
      const id = required(args.id);
      const { error } = await own(s.from("calls").delete().eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true, id };
    }
    // ----- Contacts (saved, labelled numbers) -----
    case "list_contacts": {
      let q = own(
        s.from("contacts").select("*").is("deleted_at", null).eq("is_private", false).order("name"),
      );
      if (args.search)
        q = q.or(
          `name.ilike.%${args.search}%,label.ilike.%${args.search}%,phone.ilike.%${args.search}%`,
        );
      if (args.favorites_only === true) q = q.eq("favorite", true);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data;
    }
    case "create_contact": {
      const name = String(required(args.name));
      const dupe = await recentDuplicate(s, user_id, "contacts", "name", name);
      if (dupe) return dupe;
      const { data, error } = await s
        .from("contacts")
        .insert({
          user_id,
          name,
          phone: String(required(args.phone)),
          label: (args.label as string | undefined) ?? null,
          notes: (args.notes as string | undefined) ?? null,
          favorite: args.favorite === true,
          is_private: args.is_private === true,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_contact": {
      const id = required(args.id);
      const patch: Record<string, unknown> = {};
      for (const k of ["name", "phone", "label", "notes", "favorite", "is_private"] as const) {
        if (args[k] !== undefined) patch[k] = args[k] === "" ? null : args[k];
      }
      const { data, error } = await own(
        s
          .from("contacts")
          .update(patch as any)
          .eq("id", id),
      )
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "delete_contact": {
      const id = required(args.id);
      const { error } = await own(
        s.from("contacts").update({ deleted_at: new Date().toISOString() }).eq("id", id),
      );
      if (error) throw new Error(error.message);
      return { ok: true, id };
    }

    case "confirm_outbound_call": {
      const target = await resolveOutboundTarget(s, own, user_id, args);
      const readback = await buildReadback(s, user_id, target);
      const docs = await collectCallDocuments(s, own, args);
      return {
        needs_confirmation: true,
        ...readback,
        documents: docs.map((d) => ({ id: d.id, title: d.title, file_name: d.file_name })),
        document_titles: docs.map((d) => d.title),
        spoken_confirmation: readback.spoken_confirmation + documentsSentence(docs),
        confirmation_token: await mintCallConfirmation(
          user_id,
          readback.to_number,
          readback.scheduled_at,
        ),
        instruction:
          "Read spoken_confirmation to the user verbatim and wait for a clear yes. " +
          "Then call schedule_outbound_call with the same phone/scheduled_at plus this confirmation_token.",
      };
    }
    case "schedule_outbound_call": {
      const { placeOutboundCallResilient: placeOutboundCall } = await import(
        "@/lib/outbound-calls.server"
      );
      const target = await resolveOutboundTarget(s, own, user_id, args);
      const readback = await buildReadback(s, user_id, target);

      const token = args.confirmation_token ? String(args.confirmation_token) : null;
      if (
        !token ||
        !(await verifyCallConfirmation(token, user_id, readback.to_number, readback.scheduled_at))
      ) {
        return {
          needs_confirmation: true,
          placed: false,
          ...readback,
          confirmation_token: await mintCallConfirmation(
            user_id,
            readback.to_number,
            readback.scheduled_at,
          ),
          instruction:
            "No valid confirmation. Read spoken_confirmation to the user verbatim, get an explicit yes, " +
            "then call schedule_outbound_call again with this confirmation_token and the same number/time.",
        };
      }

      const phone = target.phone;
      const contact = target.contact;
      const callDocs = await collectCallDocuments(s, own, args);
      const placement = await placeOutboundCall({
        toNumber: phone,
        whenIso: (args.scheduled_at as string | undefined) ?? null,
        purpose: target.purpose ?? null,
        contactName: contact,
        userId: user_id,
        firstMessage: (args.first_message as string | undefined) ?? null,
        documents: callDocs,
      });
      const queued = "queued" in placement;
      const result = placement as any;

      // Track it on the call list so it shows up in the UI and future reads.
      const { data: logged } = await s
        .from("calls")
        .insert({
          user_id,
          contact_name: contact ?? result.to_number,
          phone: result.to_number,
          purpose: target.purpose ?? "Automated outbound agent call",
          scheduled_at: result.scheduled_at,
          status: queued || result.mode === "scheduled" ? "pending" : "completed",
          is_agent_call: true,
          outbound_mode: queued ? "scheduled" : result.mode,
          batch_id: result.batch_id ?? null,
          conversation_id: result.conversation_id ?? null,
          placed_at: !queued && result.mode === "immediate" ? new Date().toISOString() : null,
          contact_id: target.contact_id,
          notes:
            `Confirmed by voice: ${readback.spoken_confirmation}` +
            (callDocs.length
              ? `\nDocuments: ${callDocs.map((d) => d.title).join(", ")}`
              : "") +
            (queued ? `\nQueued for automatic retry: ${result.reason}` : ""),
          disposition:
            queued
              ? `Preflight failed — queued for automatic retry (next attempt ${result.next_attempt_at})`
              : result.mode === "scheduled"
              ? `Scheduled outbound agent call (batch ${result.batch_id ?? "n/a"})`
              : "Outbound agent call placed",
        })
        .select()
        .single();

      if (logged?.id && callDocs.length) {
        await s.from("document_links").upsert(
          callDocs.map((d) => ({
            user_id,
            document_id: d.id,
            entity_type: "calls",
            entity_id: logged.id,
          })),
          { onConflict: "document_id,entity_type,entity_id" },
        );
      }

      if (queued && logged?.id && result.retry_id) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        await supabaseAdmin
          .from("outbound_call_retries")
          .update({ call_id: logged.id })
          .eq("id", result.retry_id);
      }

      return {
        ...result,
        placed: !queued,
        confirmed: true,
        call: logged,
        ...(queued
          ? {
              spoken_status:
                `I couldn't get the line ready just now (${result.reason}). I've queued the call and I'll keep retrying automatically — the next attempt is ${result.next_attempt_at}, and it will still go out for the time you asked for.`,
            }
          : {}),
        documents: callDocs.map((d) => ({ id: d.id, title: d.title, file_name: d.file_name })),
        document_titles: callDocs.map((d) => d.title),
      };
    }
    case "cancel_outbound_call": {
      const { cancelOutboundCall } = await import("@/lib/outbound-calls.server");
      return await cancelOutboundCall(String(required(args.batch_id)));
    }
    case "list_call_retries": {
      const { listOutboundRetries } = await import("@/lib/outbound-calls.server");
      const rows = await listOutboundRetries(user_id, Boolean(args.include_resolved));
      return {
        retries: rows.map((r: any) => ({
          retry_id: r.id,
          to_number: r.to_number,
          contact_name: r.contact_name,
          purpose: r.purpose,
          requested_at: r.requested_at,
          attempts: r.attempts,
          max_attempts: r.max_attempts,
          next_attempt_at: r.next_attempt_at,
          status: r.status,
          reason: r.last_error,
        })),
      };
    }
    case "cancel_call_retry": {
      const { cancelOutboundRetry } = await import("@/lib/outbound-calls.server");
      return await cancelOutboundRetry(user_id, String(required(args.retry_id)));
    }

    case "update_profile": {
      const patch: Record<string, unknown> = {};
      for (const k of [
        "full_name",
        "preferred_name",
        "email",
        "phone",
        "address",
        "birthday",
        "timezone",
        "pronouns",
        "notes",
      ] as const) {
        if (args[k] !== undefined) patch[k] = args[k] === "" ? null : args[k];
      }
      const { data, error } = await s
        .from("profiles")
        .upsert({ user_id, ...patch }, { onConflict: "user_id" })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "list_assistant_looks": {
      const { ASSISTANT_LOOKS } = await import("@/lib/assistant-looks");
      const { data } = await s
        .from("profiles")
        .select("assistant_look")
        .eq("user_id", user_id)
        .maybeSingle();
      return {
        current: data?.assistant_look ?? "atlas",
        looks: ASSISTANT_LOOKS.map((l) => ({ id: l.id, name: l.name, tagline: l.tagline })),
      };
    }
    case "set_assistant_look": {
      const { matchLook, lookReadback } = await import("@/lib/assistant-looks");
      const raw = String(required(args.look));
      const look = matchLook(raw);
      if (!look)
        return {
          ok: false,
          error: `Unknown look "${raw}". Available: Atlas, Juniper, Orion, Aurora.`,
        };
      const { error } = await s
        .from("profiles")
        .upsert({ user_id, assistant_look: look.id }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      return { ok: true, look: look.id, spoken_confirmation: lookReadback(look) };
    }
    case "list_vault_items": {
      const [pri, exp, tsk, gro] = await Promise.all([
        own(s.from("priorities").select("*").eq("is_private", true)),
        own(s.from("expenses").select("*").eq("is_private", true)),
        own(s.from("tasks").select("*").eq("is_private", true)),
        own(s.from("grocery_items").select("*").eq("is_private", true)),
      ]);
      return {
        priorities: pri.data,
        expenses: exp.data,
        tasks: tsk.data,
        grocery: gro.data,
      };
    }

    // ----- Writes (priorities) -----
    case "create_priority": {
      const dupe = await recentDuplicate(s, user_id, "priorities", "title", required(args.title));
      if (dupe) return dupe;
      const { data, error } = await s
        .from("priorities")
        .insert({
          user_id,
          title: required(args.title),
          note: args.note ?? null,
          due_date: args.due_date ?? null,
          is_private: !!args.is_private,
        })
        .select()
        .single();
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
      // Soft delete so the item lands in Trash, exactly like the UI.
      const { error } = await own(
        s
          .from("priorities")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Writes (tasks) -----
    case "create_task": {
      const dupe = await recentDuplicate(s, user_id, "tasks", "title", required(args.title));
      if (dupe) return dupe;
      const { data, error } = await s
        .from("tasks")
        .insert({
          user_id,
          title: required(args.title),
          area: (args.area as string) ?? "todo",
          due_date: args.due_date ?? null,
          is_private: !!args.is_private,
        })
        .select()
        .single();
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
      const { error } = await own(
        s
          .from("tasks")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Writes (expenses) -----
    case "create_expense": {
      const dupe = await recentDuplicate(s, user_id, "expenses", "name", required(args.name));
      if (dupe) return dupe;
      const { data, error } = await s
        .from("expenses")
        .insert({
          user_id,
          name: required(args.name),
          amount: Number(args.amount ?? 0),
          category: args.category ?? null,
          due_date: args.due_date ?? null,
          is_private: !!args.is_private,
          payment_account_name: args.payment_account_name ?? null,
          payment_account_last4: args.payment_account_last4 ?? null,
          reimbursable: !!args.reimbursable,
          reimburse_from: args.reimburse_from ?? null,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "mark_expense_paid": {
      const { error } = await own(
        s
          .from("expenses")
          .update({ paid: args.paid !== false })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "update_expense": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of [
        "name",
        "amount",
        "category",
        "due_date",
        "recurrence",
        "paid",
        "is_private",
        "payment_account_name",
        "payment_account_last4",
        "reimbursable",
        "reimburse_from",
      ] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      if (patch.reimbursable === false) {
        patch.submitted_at = null;
        patch.reimbursed_at = null;
        patch.reimburse_from = null;
      }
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
        s
          .from("expenses")
          .update({ archived_at: new Date().toISOString() })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }


    // ----- Writes (grocery) -----
    case "add_grocery_item": {
      const dupe = await recentDuplicate(s, user_id, "grocery_items", "name", required(args.name));
      if (dupe) return dupe;
      const { data, error } = await s
        .from("grocery_items")
        .insert({
          user_id,
          name: required(args.name),
          qty: Number(args.qty ?? 1),
          category: args.category ?? "Other",
          is_private: !!args.is_private,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "mark_grocery_bought": {
      const { error } = await own(
        s
          .from("grocery_items")
          .update({
            checked: true,
            checked_at: new Date().toISOString(),
          })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "update_grocery_item": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of [
        "name",
        "qty",
        "unit",
        "category",
        "note",
        "aisle",
        "est_price",
        "checked",
        "is_private",
      ] as const) {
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
      const kind = required(args.kind) as "priorities" | "tasks" | "expenses";
      const id = required(args.id);
      const date = required(args.date);
      const column = "due_date";
      const { error } = await own((s.from(kind) as any).update({ [column]: date }).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Vault notes -----
    case "add_vault_note": {
      const { data, error } = await s
        .from("vault_notes")
        .insert({
          user_id,
          title: (args.title as string) ?? "",
          body: (args.body as string) ?? "",
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    case "update_vault_note": {
      const id = required(args.id);
      const patch: any = {};
      for (const k of ["title", "body"] as const) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      const { error } = await own(s.from("vault_notes").update(patch).eq("id", id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "delete_vault_note": {
      const { error } = await own(
        s
          .from("vault_notes")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case "set_item_private": {
      const kind = required(args.kind) as
        | "priorities"
        | "tasks"
        | "expenses"
        | "grocery_items";
      const { error } = await own(
        (s.from(kind) as any).update({ is_private: !!args.is_private }).eq("id", required(args.id)),
      );
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // ----- Shared command vocabulary (same as email subjects) -----
    case "resolve_command": {
      const { parseForUser } = await import("@/lib/command-exec.server");
      const { buildDraft, commandHelp } = await import("@/lib/command-router");
      const phrase = required(args.phrase ?? args.text ?? args.command);
      const { command, areas } = await parseForUser(s, user_id, String(phrase));
      if (!command) {
        return {
          recognized: false,
          hint: "Ask the user which category they mean.",
          commands: commandHelp(areas),
        };
      }
      const draft = buildDraft(command, String(args.details ?? ""));
      return {
        recognized: true,
        verb: command.verb,
        category: command.category,
        area: command.areaSlug,
        document_category: command.docCategory,
        reimbursable: command.reimbursable,
        canonical: command.canonical,
        title: draft.target,
        fields: draft.patch,
        missing: draft.missing,
        next_tool:
          command.verb === "add"
            ? `create_${command.category}`
            : command.verb === "del"
              ? `delete_${command.category}`
              : `update_${command.category}`,
      };
    }
    case "run_command": {
      const { parseForUser, executeCommand } = await import("@/lib/command-exec.server");
      const { buildDraft } = await import("@/lib/command-router");
      const phrase = required(args.phrase ?? args.text ?? args.command);
      const { command } = await parseForUser(s, user_id, String(phrase));
      if (!command) throw new Error("I could not tell which category that is.");
      if (command.category === "vault") {
        throw new Error("Vault locked — private access is not unlocked");
      }
      const draft = buildDraft(command, String(args.details ?? ""));
      return executeCommand(s, user_id, draft);
    }
    case "find_item": {
      const { rankByTitle, TABLE_FOR, TITLE_COLUMN } = await import("@/lib/command-router");
      const category = String(required(args.category)) as keyof typeof TABLE_FOR;
      const table = TABLE_FOR[category];
      if (!table) throw new Error(`Unknown category: ${category}`);
      const titleCol = TITLE_COLUMN[category];
      let q = own((s as any).from(table).select(`id,${titleCol}`).limit(200));
      if (
        ["tasks", "priorities", "appointments", "contacts", "vault_notes", "documents"].includes(
          table,
        )
      ) {
        q = q.is("deleted_at", null);
      }
      if (table === "tasks" && args.area) q = q.eq("area", String(args.area));
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      const rows = (data ?? []).map((r: any) => ({
        id: String(r.id),
        title: String(r[titleCol] ?? ""),
      }));
      const scored = rankByTitle(rows, String(required(args.search)), "title");
      return {
        category,
        search: args.search,
        candidates: scored.slice(0, 5).map((r) => ({ id: r.id, title: r.title })),
      };
    }

    // ----- Slack (post as Jessica) -----
    case "send_slack_message": {
      const { planitChannelId, postMessage, lookupByEmail, openDm } = await import(
        "@/lib/slack.server"
      );
      const text = String(required(args.text));
      let channel: string | null = null;
      if (args.dm_email) {
        const slackUser = await lookupByEmail(String(args.dm_email).toLowerCase());
        if (!slackUser) throw new Error(`No Slack member found for ${args.dm_email}.`);
        channel = await openDm(slackUser);
      } else if (args.channel && String(args.channel).startsWith("C")) {
        channel = String(args.channel);
      } else {
        channel = await planitChannelId();
      }
      if (!channel) throw new Error("Could not find the #plan-it channel in Slack.");
      const sent = await postMessage({ channel, text });
      return { ok: true, channel: sent.channel, ts: sent.ts, text };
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
      const { data, error } = await s.rpc("admin_list_messages", {
        _only_open: args.only_open !== false,
      });
      if (error) throw new Error(error.message);
      return data;
    }
    case "admin_grant_role": {
      const { error } = await s
        .from("user_roles")
        .upsert(
          { user_id: required(args.user_id), role: required(args.role) },
          { onConflict: "user_id,role" },
        );
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor,
        action: "grant_role",
        target_user: args.user_id,
        details: { role: args.role, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_revoke_role": {
      const { error } = await s
        .from("user_roles")
        .delete()
        .eq("user_id", required(args.user_id))
        .eq("role", required(args.role));
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor,
        action: "revoke_role",
        target_user: args.user_id,
        details: { role: args.role, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_resolve_message": {
      const id = required(args.id);
      const resolved = args.resolved !== false;
      const { error } = await s
        .from("contact_messages")
        .update({ resolved_at: resolved ? new Date().toISOString() : null })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor,
        action: "resolve_message",
        target_user: null,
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
        actor,
        action: "override_subscription",
        target_user: user,
        details: { plan: args.plan, status: args.status, via: "voice_agent" },
      });
      return { ok: true };
    }
    case "admin_end_trial": {
      const user = required(args.user_id);
      const { error } = await s
        .from("subscriptions")
        .update({
          status: "expired",
          trial_ends_at: new Date().toISOString(),
        })
        .eq("user_id", user)
        .eq("status", "trialing");
      if (error) throw new Error(error.message);
      await s.from("admin_audit_log").insert({
        actor,
        action: "end_trial",
        target_user: user,
        details: { via: "voice_agent" },
      });
      return { ok: true };
    }
    default:
      throw new Error(`Unknown admin tool: ${tool}`);
  }
}

function required<T>(v: T | undefined | null): T {
  if (v === undefined || v === null || v === "") throw new Error("missing required argument");
  return v;
}

const LINK_KINDS = [
  "expenses",
  "tasks",
  "priorities",
  "appointments",
  "calls",
  "contacts",
  "grocery_items",
] as const;
type LinkKind = (typeof LINK_KINDS)[number];

function requireLinkKind(v: unknown): LinkKind {
  const k = String(required(v as any));
  if (!(LINK_KINDS as readonly string[]).includes(k)) {
    throw new Error(`Unsupported kind "${k}". Use one of: ${LINK_KINDS.join(", ")}`);
  }
  return k as LinkKind;
}

/** Find a document by id, or fuzzy-match by title when the user names it aloud. */
async function resolveDocument(s: Admin, own: (q: any) => any, args: Record<string, any>) {
  const base = () =>
    own(
      s
        .from("documents")
        .select(
          "id,title,file_name,mime_type,storage_path,category,description,summary,doc_date,created_at",
        )
        .is("deleted_at", null)
        .eq("is_private", false),
    );
  const id = args.document_id ?? args.doc_id;
  if (id) {
    const { data, error } = await base().eq("id", String(id)).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("document not found");
    return data as any;
  }
  const search = args.document_search ?? args.document_title;
  if (!search) throw new Error("Provide document_id or document_search");
  const rows = await searchDocumentRows(base, String(search));
  const ranked = rankDocuments(rows, String(search));
  if (!ranked.length) throw new Error(`No document matching "${search}"`);
  if (ranked.length > 1 && !hasClearWinner(ranked, String(search))) {
    throw new AmbiguousDocumentError(String(search), ranked);
  }
  return ranked[0];
}

/**
 * Widen the lookup beyond a title `ilike` so ranking has real candidates to
 * order: title, file name, description and cached summary are all searched.
 */
async function searchDocumentRows(base: () => any, term: string): Promise<any[]> {
  const like = `%${term.replace(/[%,]/g, " ").trim()}%`;
  const { data, error } = await base()
    .or(
      `title.ilike.${like},file_name.ilike.${like},description.ilike.${like},summary.ilike.${like}`,
    )
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw new Error(error.message);
  return (data ?? []) as any[];
}

/** Make sure the row the document is being attached to belongs to this user. */
type CallDocument = {
  id: string;
  title: string;
  file_name: string;
  url: string | null;
  summary: string | null;
};

/**
 * Documents the agent should carry into an outbound call: resolved from
 * `document_ids` / `document_id` / `document_search`, each with a 2-hour signed
 * link so the callee-facing agent can reference or send the file.
 */
/**
 * Extract reminder-worthy items from a digest and store them as pending
 * suggestions. De-duped by fingerprint so repeat runs never pile up copies.
 */
async function storeActionables(
  s: Admin,
  userId: string,
  documentId: string,
  title: string,
  summary: any,
  version: number,
): Promise<number> {
  try {
    const { extractActionables, actionableFingerprint } = await import(
      "@/lib/document-summary.server"
    );
    const items = await extractActionables({
      title,
      summary,
      today: new Date().toISOString().slice(0, 10),
    });
    if (!items.length) return 0;
    await s.from("document_actionables").upsert(
      items.map((a) => ({
        user_id: userId,
        document_id: documentId,
        summary_version: version,
        kind: a.kind,
        title: a.title,
        detail: a.detail ?? null,
        due_date: a.due_date ?? null,
        due_time: a.due_time ?? null,
        all_day: !a.due_time,
        lead_days: a.lead_days ?? 0,
        fingerprint: actionableFingerprint(a),
      })),
      { onConflict: "document_id,fingerprint", ignoreDuplicates: true },
    );
    return items.length;
  } catch (e) {
    console.error("actionable extraction failed (non-fatal)", e);
    return 0;
  }
}

/** Normalize a tool arg that may arrive as an array, a JSON array string, or a comma/"and"-separated phrase. */
function toStringList(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) {
    return value.flatMap((v) => toStringList(v));
  }
  const raw = String(value).trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return toStringList(parsed);
    } catch {
      /* fall through to delimiter split */
    }
  }
  return raw
    .split(/\s*(?:,|;|\||\band\b)\s*/i)
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Human list: "A", "A and B", "A, B and C". */
function joinTitles(titles: string[]): string {
  if (titles.length <= 1) return titles[0] ?? "";
  if (titles.length === 2) return `${titles[0]} and ${titles[1]}`;
  return `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`;
}

/** Read-back clause naming every document going along on the call. */
function documentsSentence(docs: Array<{ title: string }>): string {
  if (!docs.length) return "";
  const titles = joinTitles(docs.map((d) => `"${d.title}"`));
  return docs.length === 1
    ? ` I'll bring the document ${titles} along for that call.`
    : ` I'll bring ${docs.length} documents along for that call: ${titles}.`;
}

/**
 * Resolve every document the user wants carried on a call.
 *
 * Accepts any mix of:
 *   document_ids: ["uuid", ...]  (or a single document_id / doc_id)
 *   document_searches: ["water bill", "proposal"]  (or document_search /
 *   document_title, which may itself be "the water bill and the proposal")
 *
 * Titles are matched case-insensitively; an unmatched or ambiguous term throws
 * so the agent can ask the user which file they meant. Results are de-duped by
 * document id and each gets a 2h signed link plus its cached AI summary.
 */
async function collectCallDocuments(
  s: Admin,
  own: (q: any) => any,
  args: Record<string, any>,
): Promise<CallDocument[]> {
  const select =
    "id,title,file_name,description,storage_path,summary,category,doc_date,created_at";
  const base = () =>
    own(
      s
        .from("documents")
        .select(select)
        .is("deleted_at", null)
        .eq("is_private", false),
    );

  const ids = Array.from(
    new Set([...toStringList(args.document_ids), ...toStringList(args.document_id ?? args.doc_id)]),
  );
  const searches = Array.from(
    new Set([
      ...toStringList(args.document_searches ?? args.document_titles),
      ...toStringList(args.document_search ?? args.document_title),
    ]),
  );

  const found = new Map<string, any>();

  if (ids.length) {
    const { data, error } = await base().in("id", ids);
    if (error) throw new Error(error.message);
    for (const row of (data ?? []) as any[]) found.set(row.id, row);
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length) {
      throw new Error(
        `Document not found: ${missing.join(", ")}. Use list_documents to get valid ids.`,
      );
    }
  }

  for (const term of searches) {
    const rows = await searchDocumentRows(base, term);
    const ranked = rankDocuments(rows, term);
    if (!ranked.length) throw new Error(`No document matching "${term}"`);
    if (ranked.length > 1 && !hasClearWinner(ranked, term)) {
      // An already-selected match wins; otherwise surface the ranked options.
      if (ranked.some((r) => found.has(r.id))) continue;
      throw new AmbiguousDocumentError(term, ranked);
    }
    found.set(ranked[0].id, ranked[0]);
  }

  const out: CallDocument[] = [];
  for (const d of found.values()) {
    let url: string | null = null;
    if (d.storage_path) {
      const { data: signed } = await s.storage
        .from("documents")
        .createSignedUrl(d.storage_path, 7200);
      url = signed?.signedUrl ?? null;
    }
    out.push({
      id: d.id,
      title: d.title,
      file_name: d.file_name,
      url,
      summary: d.summary ?? d.description ?? null,
    });
  }
  return out;
}

async function assertOwnsEntity(
  s: Admin,
  own: (q: any) => any,
  kind: LinkKind,
  entityId: string,
) {
  const { data, error } = await own(
    (s.from(kind) as any).select("id").eq("id", entityId),
  ).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`${kind.replace(/_/g, " ")} not found`);
}

/**
 * Idempotency for creates: the agent retries a tool call when a response is
 * slow, which would otherwise duplicate the row. If the same user created a
 * row with the same label seconds ago, return that row instead of inserting.
 */
async function recentDuplicate(
  s: any,
  user_id: string,
  table: string,
  labelColumn: string,
  label: unknown,
): Promise<any | null> {
  if (typeof label !== "string" || !label.trim()) return null;
  const since = new Date(Date.now() - 30_000).toISOString();
  const { data } = await s
    .from(table)
    .select("*")
    .eq("user_id", user_id)
    .eq(labelColumn, label)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1);
  const row = (data ?? [])[0];
  return row ? { ...row, _deduped: true } : null;
}
// ---------- Outbound call resolution + spoken confirmation ----------

type OutboundTarget = {
  phone: string;
  contact: string | null;
  contact_id: string | null;
  purpose: string | null;
  scheduled_at: string | null;
  source: "explicit" | "contact" | "call_list" | "profile";
};

/**
 * Work out which number the agent is about to dial: an explicit number, a saved
 * contact (by id or fuzzy name), a call-list row, or the user's own profile
 * number when they say "call me".
 */
async function resolveOutboundTarget(
  s: Admin,
  own: (q: any) => any,
  user_id: string,
  args: Record<string, any>,
): Promise<OutboundTarget> {
  let phone: string | null = args.phone ? String(args.phone) : null;
  let contact: string | null = args.contact_name ? String(args.contact_name) : null;
  let contact_id: string | null = args.contact_id ? String(args.contact_id) : null;
  let purpose: string | null = args.purpose ? String(args.purpose) : null;
  let source: OutboundTarget["source"] = phone ? "explicit" : "contact";

  if (!phone && contact_id) {
    const { data: row } = await own(
      s.from("contacts").select("id,name,phone,notes").is("deleted_at", null).eq("id", contact_id),
    ).maybeSingle();
    if (!row) throw new Error("contact not found");
    phone = row.phone;
    contact = contact ?? row.name;
    source = "contact";
  }
  if (!phone && contact) {
    const { data: matches } = await own(
      s
        .from("contacts")
        .select("id,name,phone")
        .is("deleted_at", null)
        .ilike("name", `%${contact}%`)
        .limit(2),
    );
    const rows = matches ?? [];
    if (rows.length > 1) {
      throw new Error(
        `Ambiguous contact "${contact}" — matches ${rows.map((r: any) => r.name).join(", ")}. Ask which one.`,
      );
    }
    if (rows[0]) {
      phone = rows[0].phone;
      contact = rows[0].name;
      contact_id = rows[0].id;
      source = "contact";
    }
  }
  if (!phone && args.call_id) {
    const { data: row } = await own(
      s.from("calls").select("contact_name,phone,purpose").eq("id", args.call_id),
    ).maybeSingle();
    if (!row) throw new Error("call not found");
    phone = row.phone;
    contact = contact ?? row.contact_name;
    purpose = purpose ?? row.purpose;
    source = "call_list";
  }
  if (!phone && contact) {
    const { data: match } = await own(
      s
        .from("calls")
        .select("contact_name,phone,purpose")
        .ilike("contact_name", `%${contact}%`)
        .not("phone", "is", null)
        .limit(1),
    );
    const row = (match ?? [])[0];
    if (row) {
      phone = row.phone;
      purpose = purpose ?? row.purpose;
      source = "call_list";
    }
  }
  if (!phone && args.call_me === true) {
    const { data: prof } = await s
      .from("profiles")
      .select("phone,preferred_name,full_name")
      .eq("user_id", user_id)
      .maybeSingle();
    phone = prof?.phone ?? null;
    contact = contact ?? prof?.preferred_name ?? prof?.full_name ?? null;
    source = "profile";
  }
  if (!phone) {
    throw new Error(
      "Missing required argument: phone (or a saved contact / call_id, or call_me:true)",
    );
  }

  const { toE164 } = await import("@/lib/outbound-calls.server");
  return {
    phone: toE164(phone),
    contact,
    contact_id,
    purpose,
    scheduled_at: args.scheduled_at ? String(args.scheduled_at) : null,
    source,
  };
}

/** Digit-by-digit readback so the agent speaks the number clearly. */
function spellNumber(e164: string): string {
  const d = e164.replace(/\D/g, "");
  const body = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  if (body.length !== 10) return d.split("").join(" ");
  return `${body.slice(0, 3).split("").join(" ")}, ${body.slice(3, 6).split("").join(" ")}, ${body.slice(6).split("").join(" ")}`;
}

async function buildReadback(s: Admin, user_id: string, target: OutboundTarget) {
  const { data: prof } = await s
    .from("profiles")
    .select("timezone")
    .eq("user_id", user_id)
    .maybeSingle();
  const tz = prof?.timezone || "UTC";
  const when = target.scheduled_at ? new Date(target.scheduled_at) : null;
  const valid = when && !Number.isNaN(when.getTime());
  const immediate = !valid || when!.getTime() - Date.now() <= 60_000;
  let whenSpoken = "right now";
  if (!immediate) {
    try {
      whenSpoken = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "long",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(when!);
    } catch {
      whenSpoken = when!.toISOString();
    }
  }
  const who = target.contact ? `${target.contact} at ` : "";
  return {
    to_number: target.phone,
    to_number_spoken: spellNumber(target.phone),
    contact_name: target.contact,
    number_source: target.source,
    scheduled_at: immediate ? null : when!.toISOString(),
    scheduled_at_spoken: whenSpoken,
    timezone: tz,
    purpose: target.purpose,
    spoken_confirmation:
      `Just to confirm — I'll call ${who}${spellNumber(target.phone)} ${immediate ? "right now" : `on ${whenSpoken}`}` +
      `${target.purpose ? `, about ${target.purpose}` : ""}. Should I go ahead?`,
  };
}

const CONFIRM_TTL_MS = 10 * 60 * 1000;

function confirmSecret(): string {
  const secret = process.env.AGENT_SYNC_ADMIN_TOKEN ?? process.env.ELEVENLABS_TOOL_SECRET;
  if (!secret) throw new Error("confirmation secret missing");
  return secret;
}

async function mintCallConfirmation(user_id: string, to: string, scheduled: string | null) {
  const issued = Date.now();
  return `${issued}.${confirmDigest(user_id, to, scheduled, issued)}`;
}

function confirmDigest(user_id: string, to: string, scheduled: string | null, issued: number) {
  return createHmac("sha256", confirmSecret())
    .update(`${user_id}|${to}|${scheduled ?? "now"}|${issued}`)
    .digest("hex")
    .slice(0, 32);
}

async function verifyCallConfirmation(
  token: string,
  user_id: string,
  to: string,
  scheduled: string | null,
) {
  const [issuedRaw, digest] = token.split(".");
  const issued = Number(issuedRaw);
  if (!Number.isFinite(issued) || !digest) return false;
  if (Date.now() - issued > CONFIRM_TTL_MS || issued > Date.now() + 60_000) return false;
  const expected = confirmDigest(user_id, to, scheduled, issued);
  const a = Buffer.from(digest);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
