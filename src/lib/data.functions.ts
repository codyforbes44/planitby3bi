import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { advance, type Recurrence } from "./recurrence";

const RecurrenceSchema = z.enum(["none", "daily", "weekly", "monthly", "yearly"]);

// ---------- Priorities ----------
export const listPriorities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("priorities")
      .select("*")
      .eq("is_private", !!data.private)
      .is("deleted_at", null)
      .order("done", { ascending: true })
      .order("position", { ascending: true });
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  });

export const createPriority = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    title: z.string().min(1),
    note: z.string().nullable().optional(),
    due_date: z.string().nullable().optional(),
    recurrence: RecurrenceSchema.optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: max } = await context.supabase
      .from("priorities").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
    const position = (max?.position ?? -1) + 1;
    const { data: row, error } = await context.supabase
      .from("priorities")
      .insert({
        user_id: context.userId,
        title: data.title,
        note: data.note ?? null,
        due_date: data.due_date ?? null,
        recurrence: data.recurrence ?? "none",
        position,
        is_private: !!data.is_private,
      })
      .select().single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updatePriority = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    title: z.string().optional(),
    note: z.string().nullable().optional(),
    done: z.boolean().optional(),
    position: z.number().optional(),
    due_date: z.string().nullable().optional(),
    recurrence: RecurrenceSchema.optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase.from("priorities").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    // Recurrence rollover on done
    if (data.done === true) {
      const { data: row } = await context.supabase.from("priorities").select("*").eq("id", id).maybeSingle();
      if (row && row.recurrence && row.recurrence !== "none") {
        const next = advance(row.due_date, row.recurrence as Recurrence);
        await context.supabase.from("priorities").insert({
          user_id: context.userId,
          title: row.title,
          note: row.note,
          recurrence: row.recurrence,
          due_date: next,
          position: (row.position ?? 0) + 1,
        });
      }
    }
    return { ok: true };
  });

export const deletePriority = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("priorities")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Expenses ----------
export const listExpenses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    private: z.boolean().optional(),
    view: z.enum(["active", "archived", "all"]).optional(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    let q = context.supabase.from("expenses").select("*").eq("is_private", !!data.private);
    const view = data.view ?? "active";
    if (view === "active") q = q.is("archived_at", null);
    else if (view === "archived") q = q.not("archived_at", "is", null);
    const res = await q.order("created_at");
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  });

export const upsertExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    name: z.string().min(1),
    amount: z.number().nonnegative(),
    category: z.string().nullable().optional(),
    due_date: z.string().nullable().optional(),
    paid: z.boolean().optional(),
    recurrence: RecurrenceSchema.optional(),
    is_private: z.boolean().optional(),
    payment_account_name: z.string().max(80).nullable().optional(),
    payment_account_last4: z.string().regex(/^\d{4}$/).nullable().optional(),
    reimbursable: z.boolean().optional(),
    reimburse_from: z.string().max(80).nullable().optional(),
    submitted_at: z.string().nullable().optional(),
    reimbursed_at: z.string().nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { id, ...patch } = data;
      const { error } = await context.supabase.from("expenses").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.supabase.from("expenses").insert({ ...data, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const togglePaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), paid: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    // Recurrence rollover when marked paid: archive the paid row and queue next interval.
    if (data.paid) {
      const { data: row } = await context.supabase.from("expenses").select("*").eq("id", data.id).maybeSingle();
      const isRecurring = !!row && row.recurrence && row.recurrence !== "none";
      const patch: { paid: boolean; archived_at?: string } = { paid: true };
      if (isRecurring) patch.archived_at = new Date().toISOString();
      const { error } = await context.supabase.from("expenses").update(patch).eq("id", data.id);
      if (error) throw new Error(error.message);
      if (isRecurring && row) {
        const next = advance(row.due_date, row.recurrence as Recurrence);
        await context.supabase.from("expenses").insert({
          user_id: context.userId,
          name: row.name,
          amount: row.amount,
          category: row.category,
          recurrence: row.recurrence,
          due_date: next,
          paid: false,
          is_private: row.is_private,
          payment_account_name: row.payment_account_name,
          payment_account_last4: row.payment_account_last4,
          reimbursable: row.reimbursable,
          reimburse_from: row.reimburse_from,
        });
      }
      return { ok: true };
    }
    // Unpaying: clear paid and un-archive in case it was a recurring archive.
    const { error } = await context.supabase
      .from("expenses")
      .update({ paid: false, archived_at: null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("expenses").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setReimbursementStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    stage: z.enum(["pending", "submitted", "reimbursed"]),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const now = new Date().toISOString();
    const patch =
      data.stage === "reimbursed"
        ? { reimbursable: true, reimbursed_at: now }
        : data.stage === "submitted"
          ? { reimbursable: true, submitted_at: now, reimbursed_at: null }
          : { reimbursable: true, submitted_at: null, reimbursed_at: null };
    const { error } = await context.supabase.from("expenses").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Pawn ----------
export const getReimbursementReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const res = await context.supabase
      .from("expenses")
      .select("name,amount,category,due_date,paid,reimburse_from,submitted_at,reimbursed_at,payment_account_name,payment_account_last4,created_at")
      .eq("reimbursable", true)
      .eq("is_private", false)
      .order("due_date", { ascending: true, nullsFirst: false });
    if (res.error) throw new Error(res.error.message);
    const rows = (res.data ?? []).map((r) => ({
      ...r,
      amount: Number(r.amount ?? 0),
      source: r.reimburse_from ?? "Unassigned",
      category: r.category ?? "Uncategorized",
      stage: r.reimbursed_at ? "reimbursed" : r.submitted_at ? "submitted" : "pending",
    }));
    const email = (context.claims as { email?: string } | null)?.email ?? null;
    return { rows, email, generated_at: new Date().toISOString() };
  });

export const listPawn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("pawn_items")
      .select("*")
      .eq("is_private", !!data.private)
      .is("deleted_at", null)
      .order("deadline", { ascending: true, nullsFirst: false });
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  });

export const upsertPawn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    item: z.string().min(1),
    amount: z.number().nonnegative(),
    deadline: z.string().nullable().optional(),
    status: z.enum(["active", "redeemed", "forfeited"]).optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { id, ...patch } = data;
      const { error } = await context.supabase.from("pawn_items").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.supabase.from("pawn_items").insert({ ...data, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePawn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("pawn_items")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Tasks (house/business/todo) ----------
/**
 * Areas are now user-defined (see `task_areas`). The slug is just a string
 * — the unique constraint and reassignment logic live in the area helpers
 * below, not in this enum.
 */
const Area = z.string().min(1).max(64);

export const listTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ area: Area.optional(), private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("tasks")
      .select("*")
      .eq("is_private", !!data.private)
      .is("deleted_at", null)
      .order("done")
      .order("created_at");
    if (data.area) q = q.eq("area", data.area);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    title: z.string().min(1),
    area: Area,
    project: z.string().nullable().optional(),
    due_date: z.string().nullable().optional(),
    done: z.boolean().optional(),
    recurrence: RecurrenceSchema.optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { id, ...patch } = data;
      const { error } = await context.supabase.from("tasks").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.supabase.from("tasks").insert({ ...data, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), done: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("tasks").update({ done: data.done }).eq("id", data.id);
    if (error) throw new Error(error.message);
    if (data.done) {
      const { data: row } = await context.supabase.from("tasks").select("*").eq("id", data.id).maybeSingle();
      if (row && row.recurrence && row.recurrence !== "none") {
        const next = advance(row.due_date, row.recurrence as Recurrence);
        await context.supabase.from("tasks").insert({
          user_id: context.userId,
          title: row.title,
          area: row.area,
          project: row.project,
          recurrence: row.recurrence,
          due_date: next,
          done: false,
        });
      }
    }
    return { ok: true };
  });

export const deleteTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("tasks")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Seed ----------
export const seedInitial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.rpc("seed_initial_data");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Dashboard summary ----------
export const getTodaySummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [priorities, pawn, expenses, tasks] = await Promise.all([
      context.supabase.from("priorities").select("*").eq("done", false).eq("is_private", false).is("deleted_at", null).order("position"),
      context.supabase.from("pawn_items").select("*").eq("status", "active").eq("is_private", false).is("deleted_at", null).order("deadline"),
      context.supabase.from("expenses").select("*").eq("is_private", false).order("due_date", { nullsFirst: false }),
      context.supabase.from("tasks").select("*").eq("done", false).eq("is_private", false).is("deleted_at", null),
    ]);
    return {
      priorities: priorities.data ?? [],
      pawn: pawn.data ?? [],
      expenses: expenses.data ?? [],
      tasks: tasks.data ?? [],
    };
  });

// ---------- Bulk delete ----------
const BulkKind = z.enum(["priorities", "expenses", "pawn_items", "tasks", "calls"]);
export const bulkDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: BulkKind, ids: z.array(z.string().uuid()).min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    // Soft-delete kinds that have a deleted_at column; hard-delete the rest.
    const softKinds = new Set(["priorities", "tasks", "pawn_items"]);
    const table = context.supabase.from(data.kind) as unknown as {
      update: (p: Record<string, unknown>) => { in: (col: string, vals: string[]) => Promise<{ error: { message: string } | null }> };
      delete: () => { in: (col: string, vals: string[]) => Promise<{ error: { message: string } | null }> };
    };
    const { error } = softKinds.has(data.kind)
      ? await table.update({ deleted_at: new Date().toISOString() }).in("id", data.ids)
      : await table.delete().in("id", data.ids);
    if (error) throw new Error(error.message);
    return { ok: true, count: data.ids.length };
  });

// ---------- Reorder priorities ----------
export const reorderPriorities = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()) }).parse(d))
  .handler(async ({ data, context }) => {
    // Update each row's position in order
    await Promise.all(
      data.ids.map((id, idx) =>
        context.supabase.from("priorities").update({ position: idx }).eq("id", id)
      )
    );
    return { ok: true };
  });

// ---------- Rich dashboard ----------
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [priorities, pawn, expenses, tasks, changedP, changedE, changedPw, changedT] = await Promise.all([
      context.supabase.from("priorities").select("*").eq("is_private", false).is("deleted_at", null).order("position"),
      context.supabase.from("pawn_items").select("*").eq("is_private", false).is("deleted_at", null).order("deadline", { nullsFirst: false }),
      context.supabase.from("expenses").select("*").eq("is_private", false).order("due_date", { nullsFirst: false }),
      context.supabase.from("tasks").select("*").eq("is_private", false).is("deleted_at", null).order("created_at", { ascending: false }),
      context.supabase.from("priorities").select("id,title,updated_at,done").eq("is_private", false).is("deleted_at", null).gte("updated_at", since).order("updated_at", { ascending: false }).limit(10),
      context.supabase.from("expenses").select("id,name,updated_at,paid").eq("is_private", false).gte("updated_at", since).order("updated_at", { ascending: false }).limit(10),
      context.supabase.from("pawn_items").select("id,item,updated_at,status").eq("is_private", false).is("deleted_at", null).gte("updated_at", since).order("updated_at", { ascending: false }).limit(10),
      context.supabase.from("tasks").select("id,title,area,updated_at,done").eq("is_private", false).is("deleted_at", null).gte("updated_at", since).order("updated_at", { ascending: false }).limit(10),
    ]);
    return {
      priorities: priorities.data ?? [],
      pawn: pawn.data ?? [],
      expenses: expenses.data ?? [],
      tasks: tasks.data ?? [],
      changed: {
        priorities: changedP.data ?? [],
        expenses: changedE.data ?? [],
        pawn: changedPw.data ?? [],
        tasks: changedT.data ?? [],
      },
    };
  });

// ---------- Export ----------
function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

export const exportBundle = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [priorities, expenses, pawn, tasks, grocery, areas, vaultNotes, calls, appointments, profile] =
      await Promise.all([
        context.supabase.from("priorities").select("*").is("deleted_at", null).order("position"),
        context.supabase.from("expenses").select("*").order("due_date", { nullsFirst: false }).order("created_at"),
        context.supabase.from("pawn_items").select("*").is("deleted_at", null).order("deadline", { nullsFirst: false }),
        context.supabase.from("tasks").select("*").is("deleted_at", null).order("area").order("created_at"),
        context.supabase.from("grocery_items").select("*").order("category").order("position"),
        context.supabase.from("task_areas").select("*").order("position"),
        context.supabase.from("vault_notes").select("*").is("deleted_at", null).order("updated_at", { ascending: false }),
        context.supabase.from("calls").select("*").order("status").order("created_at"),
        context.supabase.from("appointments").select("*").is("deleted_at", null).order("starts_at"),
        context.supabase.from("profiles").select("*").eq("user_id", context.userId).maybeSingle(),
      ]);
    return {
      priorities: priorities.data ?? [],
      expenses: expenses.data ?? [],
      pawn: pawn.data ?? [],
      tasks: tasks.data ?? [],
      grocery: grocery.data ?? [],
      areas: areas.data ?? [],
      vaultNotes: vaultNotes.data ?? [],
      calls: calls.data ?? [],
      appointments: appointments.data ?? [],
      profile: profile.data ?? null,
      user: { email: context.claims?.email ?? null, id: context.userId },
      csv: {
        "priorities.csv": toCsv((priorities.data ?? []) as any),
        "expenses.csv": toCsv((expenses.data ?? []) as any),
        "pawn.csv": toCsv((pawn.data ?? []) as any),
        "tasks.csv": toCsv((tasks.data ?? []) as any),
        "grocery.csv": toCsv((grocery.data ?? []) as any),
        "areas.csv": toCsv((areas.data ?? []) as any),
        "vault-notes.csv": toCsv((vaultNotes.data ?? []) as any),
        "calls.csv": toCsv((calls.data ?? []) as any),
        "appointments.csv": toCsv((appointments.data ?? []) as any),
      },
    };
  });

// ---------- Range queries (calendar / per-list range filters) ----------
const KindEnum = z.enum(["priorities", "expenses", "pawn", "tasks"]);
const RangeInput = z.object({
  /** ISO date YYYY-MM-DD inclusive */
  from: z.string(),
  /** ISO date YYYY-MM-DD inclusive */
  to: z.string(),
  /** Restrict response to these kinds; omit for all. */
  kinds: z.array(KindEnum).optional(),
  /** When true, also include rows whose `updated_at` falls in range (for "completed" overlays). */
  includeCompleted: z.boolean().optional(),
});

export const listByRange = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => RangeInput.parse(d))
  .handler(async ({ data, context }) => {
    const { from, to, kinds, includeCompleted } = data;
    const wantsAll = !kinds || kinds.length === 0;
    const want = (k: z.infer<typeof KindEnum>) => wantsAll || kinds!.includes(k);
    // Inclusive end-of-day for updated_at comparisons.
    const fromTs = `${from}T00:00:00`;
    const toTs = `${to}T23:59:59`;

    const tasks = [
      want("priorities")
        ? context.supabase
            .from("priorities")
            .select("*")
            .eq("is_private", false)
            .is("deleted_at", null)
            .or(
              includeCompleted
                ? `and(due_date.gte.${from},due_date.lte.${to}),and(updated_at.gte.${fromTs},updated_at.lte.${toTs})`
                : `and(due_date.gte.${from},due_date.lte.${to})`,
            )
        : Promise.resolve({ data: [] as any[] }),
      want("expenses")
        ? context.supabase
            .from("expenses")
            .select("*")
            .eq("is_private", false)
            .or(
              includeCompleted
                ? `and(due_date.gte.${from},due_date.lte.${to}),and(updated_at.gte.${fromTs},updated_at.lte.${toTs})`
                : `and(due_date.gte.${from},due_date.lte.${to})`,
            )
        : Promise.resolve({ data: [] as any[] }),
      want("pawn")
        ? context.supabase
            .from("pawn_items")
            .select("*")
            .eq("is_private", false)
            .is("deleted_at", null)
            .or(
              includeCompleted
                ? `and(deadline.gte.${from},deadline.lte.${to}),and(updated_at.gte.${fromTs},updated_at.lte.${toTs})`
                : `and(deadline.gte.${from},deadline.lte.${to})`,
            )
        : Promise.resolve({ data: [] as any[] }),
      want("tasks")
        ? context.supabase
            .from("tasks")
            .select("*")
            .eq("is_private", false)
            .is("deleted_at", null)
            .or(
              includeCompleted
                ? `and(due_date.gte.${from},due_date.lte.${to}),and(updated_at.gte.${fromTs},updated_at.lte.${toTs})`
                : `and(due_date.gte.${from},due_date.lte.${to})`,
            )
        : Promise.resolve({ data: [] as any[] }),
    ] as const;
    const [p, e, pw, t] = await Promise.all(tasks);
    return {
      priorities: p.data ?? [],
      expenses: e.data ?? [],
      pawn: pw.data ?? [],
      tasks: t.data ?? [],
    };
  });

export const listHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ from: z.string(), to: z.string(), kinds: z.array(KindEnum).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { from, to, kinds } = data;
    const wantsAll = !kinds || kinds.length === 0;
    const want = (k: z.infer<typeof KindEnum>) => wantsAll || kinds!.includes(k);
    const fromTs = `${from}T00:00:00`;
    const toTs = `${to}T23:59:59`;

    const [p, e, pw, t] = await Promise.all([
      want("priorities")
        ? context.supabase
            .from("priorities")
            .select("*")
            .eq("done", true)
            .eq("is_private", false)
            .is("deleted_at", null)
            .gte("updated_at", fromTs)
            .lte("updated_at", toTs)
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      want("expenses")
        ? context.supabase
            .from("expenses")
            .select("*")
            .eq("paid", true)
            .eq("is_private", false)
            .gte("updated_at", fromTs)
            .lte("updated_at", toTs)
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      want("pawn")
        ? context.supabase
            .from("pawn_items")
            .select("*")
            .neq("status", "active")
            .eq("is_private", false)
            .is("deleted_at", null)
            .gte("updated_at", fromTs)
            .lte("updated_at", toTs)
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      want("tasks")
        ? context.supabase
            .from("tasks")
            .select("*")
            .eq("done", true)
            .eq("is_private", false)
            .is("deleted_at", null)
            .gte("updated_at", fromTs)
            .lte("updated_at", toTs)
            .order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
    ]);
    return {
      priorities: p.data ?? [],
      expenses: e.data ?? [],
      pawn: pw.data ?? [],
      tasks: t.data ?? [],
    };
  });

// ---------- Grocery list ----------
const GroceryCategoryEnum = z.enum([
  "Produce", "Bakery", "Dairy", "Meat", "Frozen", "Pantry", "Beverages", "Household", "Other",
]);

export const listGrocery = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("grocery_items")
      .select("*")
      .eq("is_private", !!data.private)
      .order("checked", { ascending: true })
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  });

export const addGroceryItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    name: z.string().min(1).max(120),
    qty: z.number().positive().optional(),
    unit: z.string().max(16).nullable().optional(),
    category: GroceryCategoryEnum.optional(),
    note: z.string().max(280).nullable().optional(),
    aisle: z.string().max(32).nullable().optional(),
    est_price: z.number().nonnegative().nullable().optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: max } = await context.supabase
      .from("grocery_items").select("position")
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const position = (max?.position ?? -1) + 1;
    const { data: row, error } = await context.supabase
      .from("grocery_items")
      .insert({
        user_id: context.userId,
        name: data.name,
        qty: data.qty ?? 1,
        unit: data.unit ?? null,
        category: data.category ?? "Other",
        note: data.note ?? null,
        aisle: data.aisle ?? null,
        est_price: data.est_price ?? null,
        position,
        is_private: !!data.is_private,
      })
      .select().single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateGroceryItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    name: z.string().min(1).max(120).optional(),
    qty: z.number().positive().optional(),
    unit: z.string().max(16).nullable().optional(),
    category: GroceryCategoryEnum.optional(),
    note: z.string().max(280).nullable().optional(),
    aisle: z.string().max(32).nullable().optional(),
    est_price: z.number().nonnegative().nullable().optional(),
    checked: z.boolean().optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const update = {
      ...patch,
      ...(patch.checked !== undefined
        ? { checked_at: patch.checked ? new Date().toISOString() : null }
        : {}),
    };
    const { error } = await context.supabase.from("grocery_items").update(update).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteGroceryItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("grocery_items").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const clearCheckedGrocery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error, count } = await context.supabase
      .from("grocery_items").delete({ count: "exact" }).eq("checked", true);
    if (error) throw new Error(error.message);
    return { ok: true, count: count ?? 0 };
  });

export const recentGroceryNames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("grocery_items")
      .select("name, category, unit, qty, checked_at")
      .order("checked_at", { ascending: false, nullsFirst: false })
      .limit(50);
    if (error) throw new Error(error.message);
    // De-dupe by lowercase name, keep most recent.
    const seen = new Map<string, { name: string; category: string; unit: string | null; qty: number }>();
    for (const r of data ?? []) {
      const k = r.name.toLowerCase();
      if (!seen.has(k)) seen.set(k, { name: r.name, category: r.category, unit: r.unit, qty: Number(r.qty) });
    }
    return [...seen.values()].slice(0, 20);
  });

// ---------- Task areas (user-defined nav categories) ----------
const SlugRegex = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 32)
    .replace(/^-+|-+$/g, "");
}

export const listAreas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("task_areas")
      .select("*")
      .eq("archived", false)
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createArea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    name: z.string().min(1).max(40),
    icon: z.string().min(1).max(40).optional(),
    color: z.string().max(40).nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const base = slugify(data.name) || "area";
    // Try base, then base-2, base-3, ... if taken.
    const { data: existing } = await context.supabase
      .from("task_areas").select("slug").like("slug", `${base}%`);
    const taken = new Set((existing ?? []).map((r) => r.slug));
    let slug = base;
    let n = 2;
    while (taken.has(slug)) { slug = `${base}-${n++}`; }
    if (!SlugRegex.test(slug)) throw new Error("Invalid slug");

    const { data: max } = await context.supabase
      .from("task_areas").select("position")
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const position = (max?.position ?? -1) + 1;

    const { data: row, error } = await context.supabase
      .from("task_areas")
      .insert({
        user_id: context.userId,
        slug,
        name: data.name.trim(),
        icon: data.icon ?? "ListChecks",
        color: data.color ?? null,
        position,
      })
      .select().single();
    if (error) throw new Error(error.message);
    return row;
  });

export const renameArea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    name: z.string().min(1).max(40),
    icon: z.string().min(1).max(40).optional(),
    color: z.string().max(40).nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const patch = {
      name: data.name.trim(),
      ...(data.icon !== undefined ? { icon: data.icon } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
    };
    const { error } = await context.supabase.from("task_areas").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteArea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    /** When provided, tasks move to this slug instead of being deleted. */
    reassignToSlug: z.string().min(1).nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: area, error: aErr } = await context.supabase
      .from("task_areas").select("slug").eq("id", data.id).maybeSingle();
    if (aErr) throw new Error(aErr.message);
    if (!area) throw new Error("Area not found");

    if (data.reassignToSlug) {
      const { error: mvErr } = await context.supabase
        .from("tasks").update({ area: data.reassignToSlug }).eq("area", area.slug);
      if (mvErr) throw new Error(mvErr.message);
    } else {
      const { error: rmErr } = await context.supabase
        .from("tasks").delete().eq("area", area.slug);
      if (rmErr) throw new Error(rmErr.message);
    }
    const { error: delErr } = await context.supabase.from("task_areas").delete().eq("id", data.id);
    if (delErr) throw new Error(delErr.message);
    return { ok: true };
  });

export const reorderAreas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()) }).parse(d))
  .handler(async ({ data, context }) => {
    await Promise.all(
      data.ids.map((id, idx) =>
        context.supabase.from("task_areas").update({ position: idx }).eq("id", id)
      )
    );
    return { ok: true };
  });

// ---------- Calls ----------
const CallStatus = z.enum([
  "pending", "completed", "missed", "voicemail", "no_answer", "follow_up", "cancelled",
]);

export const listCalls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("calls")
      .select("*")
      .eq("is_private", !!data.private)
      .order("scheduled_at", { ascending: true, nullsFirst: false });
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  });

export const upsertCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    contact_name: z.string().min(1),
    phone: z.string().nullable().optional(),
    purpose: z.string().nullable().optional(),
    scheduled_at: z.string().nullable().optional(),
    status: CallStatus.optional(),
    disposition: z.string().nullable().optional(),
    follow_up_at: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    is_private: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { id, ...patch } = data;
      const { error } = await context.supabase.from("calls").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.supabase
      .from("calls").insert({ ...data, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("calls").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Trash (soft-deleted items) ----------
const TrashKind = z.enum(["priorities", "tasks", "pawn_items", "vault_notes"]);
export type TrashKind = z.infer<typeof TrashKind>;

export interface TrashRow {
  kind: TrashKind;
  id: string;
  label: string;
  deleted_at: string;
}

export const listTrash = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [p, t, pw, v] = await Promise.all([
      context.supabase.from("priorities").select("id, title, deleted_at").not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
      context.supabase.from("tasks").select("id, title, area, deleted_at").not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
      context.supabase.from("pawn_items").select("id, item, deleted_at").not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
      context.supabase.from("vault_notes").select("id, title, deleted_at").not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
    ]);
    const rows: TrashRow[] = [];
    for (const r of p.data ?? []) rows.push({ kind: "priorities", id: r.id, label: r.title, deleted_at: r.deleted_at as string });
    for (const r of t.data ?? []) rows.push({ kind: "tasks", id: r.id, label: `${r.title}${r.area ? ` · ${r.area}` : ""}`, deleted_at: r.deleted_at as string });
    for (const r of pw.data ?? []) rows.push({ kind: "pawn_items", id: r.id, label: r.item, deleted_at: r.deleted_at as string });
    for (const r of v.data ?? []) rows.push({ kind: "vault_notes", id: r.id, label: r.title || "Untitled note", deleted_at: r.deleted_at as string });
    return rows.sort((a, b) => (b.deleted_at ?? "").localeCompare(a.deleted_at ?? ""));
  });

function trashTable(supabase: any, kind: TrashKind) {
  return supabase.from(kind) as {
    update: (p: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<{ error: { message: string } | null }> } & { not: (col: string, op: string, val: null) => Promise<{ error: { message: string } | null }> };
    delete: () => { eq: (col: string, val: string) => Promise<{ error: { message: string } | null }> } & { not: (col: string, op: string, val: null) => Promise<{ error: { message: string } | null }> };
  };
}

export const restoreItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: TrashKind, id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await trashTable(context.supabase, data.kind)
      .update({ deleted_at: null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const purgeItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: TrashKind, id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await trashTable(context.supabase, data.kind)
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const emptyTrash = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const kinds: TrashKind[] = ["priorities", "tasks", "pawn_items", "vault_notes"];
    let total = 0;
    for (const k of kinds) {
      const { error, count } = await (context.supabase.from(k) as any)
        .delete({ count: "exact" })
        .not("deleted_at", "is", null);
      if (error) throw new Error(error.message);
      total += count ?? 0;
    }
    return { ok: true, count: total };
  });

// ---------- Global search ----------
export type SearchHit = {
  kind: "priority" | "task" | "expense" | "pawn" | "note";
  id: string;
  title: string;
  subtitle?: string | null;
  to: string;
};

export const searchAll = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ q: z.string().min(1).max(120) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<SearchHit[]> => {
    const like = `%${data.q.replace(/[%_]/g, (m) => `\\${m}`)}%`;
    const [pri, tsk, exp, pwn, nts] = await Promise.all([
      context.supabase
        .from("priorities")
        .select("id,title,note,due_date")
        .is("deleted_at", null)
        .or(`title.ilike.${like},note.ilike.${like}`)
        .limit(8),
      context.supabase
        .from("tasks")
        .select("id,title,area,project")
        .is("deleted_at", null)
        .or(`title.ilike.${like},project.ilike.${like}`)
        .limit(8),
      context.supabase
        .from("expenses")
        .select("id,name,category,amount,due_date")
        .or(`name.ilike.${like},category.ilike.${like}`)
        .limit(8),
      context.supabase
        .from("pawn_items")
        .select("id,item,amount,status")
        .is("deleted_at", null)
        .ilike("item", like)
        .limit(8),
      context.supabase
        .from("vault_notes")
        .select("id,title,body")
        .is("deleted_at", null)
        .or(`title.ilike.${like},body.ilike.${like}`)
        .limit(8),
    ]);
    const hits: SearchHit[] = [];
    for (const r of pri.data ?? []) hits.push({ kind: "priority", id: r.id, title: r.title, subtitle: r.due_date ?? r.note ?? null, to: "/priorities" });
    for (const r of tsk.data ?? []) {
      const area = (r as { area?: string }).area;
      const to = area === "house" ? "/house" : area === "business" ? "/business" : area === "todo" ? "/todo" : `/area/${encodeURIComponent(area ?? "")}`;
      hits.push({ kind: "task", id: r.id, title: r.title, subtitle: (r as { project?: string }).project ?? area ?? null, to });
    }
    for (const r of exp.data ?? []) hits.push({ kind: "expense", id: r.id, title: r.name, subtitle: r.due_date ? `Due ${r.due_date} · $${Number(r.amount).toFixed(2)}` : `$${Number(r.amount).toFixed(2)}`, to: "/expenses" });
    for (const r of pwn.data ?? []) hits.push({ kind: "pawn", id: r.id, title: r.item, subtitle: `${r.status} · $${Number(r.amount).toFixed(2)}`, to: "/pawn" });
    for (const r of nts.data ?? []) hits.push({ kind: "note", id: r.id, title: r.title, subtitle: (r as { body?: string }).body?.slice(0, 80) ?? null, to: "/vault" });
    return hits;
  });

// ---------- Recurring rollover preview ----------
// Lists overdue, still-open recurring items the daily cron will roll forward.
export const getRolloverPreview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ tz: z.string().optional() }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    // Compute "today" as a YYYY-MM-DD in the caller's timezone (defaults to UTC).
    const tz = data.tz || "UTC";
    const todayFmt = (() => {
      try {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
        }).formatToParts(new Date());
        const y = parts.find((p) => p.type === "year")?.value;
        const m = parts.find((p) => p.type === "month")?.value;
        const day = parts.find((p) => p.type === "day")?.value;
        return `${y}-${m}-${day}`;
      } catch {
        return new Date().toISOString().slice(0, 10);
      }
    })();
    const today = todayFmt;
    const [pri, tsk, exp] = await Promise.all([
      context.supabase
        .from("priorities")
        .select("id,title,due_date,recurrence")
        .neq("recurrence", "none")
        .eq("done", false)
        .is("deleted_at", null)
        .not("due_date", "is", null)
        .lt("due_date", today)
        .order("due_date", { ascending: true }),
      context.supabase
        .from("tasks")
        .select("id,title,area,due_date,recurrence")
        .neq("recurrence", "none")
        .eq("done", false)
        .is("deleted_at", null)
        .not("due_date", "is", null)
        .lt("due_date", today)
        .order("due_date", { ascending: true }),
      context.supabase
        .from("expenses")
        .select("id,name,amount,due_date,recurrence")
        .neq("recurrence", "none")
        .eq("paid", false)
        .is("archived_at", null)
        .not("due_date", "is", null)
        .lt("due_date", today)
        .order("due_date", { ascending: true }),
    ]);
    if (pri.error) throw new Error(pri.error.message);
    if (tsk.error) throw new Error(tsk.error.message);
    if (exp.error) throw new Error(exp.error.message);

    const advanceTo = (d: string, r: string): string => {
      const todayD = new Date(today + "T00:00:00Z");
      const out = new Date(d + "T00:00:00Z");
      const bump = () => {
        if (r === "daily") out.setUTCDate(out.getUTCDate() + 1);
        else if (r === "weekly") out.setUTCDate(out.getUTCDate() + 7);
        else if (r === "monthly") out.setUTCMonth(out.getUTCMonth() + 1);
        else if (r === "yearly") out.setUTCFullYear(out.getUTCFullYear() + 1);
      };
      let guard = 0;
      while (out < todayD && guard++ < 5000) bump();
      return out.toISOString().slice(0, 10);
    };

    return {
      priorities: (pri.data ?? []).map((r) => ({ ...r, next_due: advanceTo(r.due_date as string, r.recurrence as string) })),
      tasks: (tsk.data ?? []).map((r) => ({ ...r, next_due: advanceTo(r.due_date as string, r.recurrence as string) })),
      expenses: (exp.data ?? []).map((r) => ({ ...r, next_due: advanceTo(r.due_date as string, r.recurrence as string) })),
    };
  });

// ---------- Appointments ----------
const AppointmentRecur = z.enum(["none", "daily", "weekly", "monthly", "yearly", "custom"]);
const Weekday = z.enum(["SU", "MO", "TU", "WE", "TH", "FR", "SA"]);

const AppointmentInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(1).max(200),
  location: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  starts_at: z.string(),
  ends_at: z.string().nullable().optional(),
  all_day: z.boolean().optional(),
  recurrence: AppointmentRecur.optional(),
  recur_interval: z.number().int().min(1).max(365).optional(),
  byweekday: z.array(Weekday).optional(),
  is_private: z.boolean().optional(),
  done: z.boolean().optional(),
});

export const listAppointments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("appointments")
      .select("*")
      .eq("is_private", !!data.private)
      .is("deleted_at", null)
      .order("starts_at", { ascending: true });
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  });

export const upsertAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AppointmentInput.parse(d))
  .handler(async ({ data, context }) => {
    const payload = {
      title: data.title,
      location: data.location ?? null,
      notes: data.notes ?? null,
      starts_at: data.starts_at,
      ends_at: data.ends_at ?? null,
      all_day: !!data.all_day,
      recurrence: data.recurrence ?? "none",
      recur_interval: data.recur_interval ?? 1,
      byweekday: data.byweekday ?? [],
      is_private: !!data.is_private,
      done: !!data.done,
    };
    let id = data.id;
    if (data.id) {
      const { error } = await context.supabase.from("appointments").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { data: inserted, error } = await context.supabase
        .from("appointments")
        .insert({ ...payload, user_id: context.userId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      id = inserted.id;
    }
    // Best-effort Google Calendar sync if the user has connected
    try {
      const { syncAppointmentToGoogle } = await import("./google-calendar.server");
      await syncAppointmentToGoogle(context.userId, id!);
    } catch (e) {
      console.error("google sync failed (non-fatal)", e);
    }
    return { ok: true, id };
  });

export const toggleAppointmentDone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), done: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("appointments").update({ done: data.done }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      const { deleteGoogleEventForAppointment } = await import("./google-calendar.server");
      await deleteGoogleEventForAppointment(context.userId, data.id);
    } catch (e) {
      console.error("google delete failed (non-fatal)", e);
    }
    const { error } = await context.supabase
      .from("appointments")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });