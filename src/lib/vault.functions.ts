import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// ---------- Vault notes ----------
export const listVaultNotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("vault_notes")
      .select("*")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const upsertVaultNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        title: z.string().max(200).default(""),
        body: z.string().max(20000).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { id, ...patch } = data;
      const { error } = await context.supabase
        .from("vault_notes")
        .update(patch)
        .eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true, id };
    }
    const { data: row, error } = await context.supabase
      .from("vault_notes")
      .insert({ user_id: context.userId, title: data.title, body: data.body })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, id: row.id };
  });

export const deleteVaultNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("vault_notes")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Private items aggregation ----------
export const listVaultItems = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [priorities, expenses, pawn, tasks, grocery, calls] = await Promise.all([
      context.supabase.from("priorities").select("*").eq("is_private", true).is("deleted_at", null).order("position"),
      context.supabase.from("expenses").select("*").eq("is_private", true).order("created_at"),
      context.supabase.from("pawn_items").select("*").eq("is_private", true).is("deleted_at", null).order("deadline", { nullsFirst: false }),
      context.supabase.from("tasks").select("*").eq("is_private", true).is("deleted_at", null).order("created_at"),
      context.supabase.from("grocery_items").select("*").eq("is_private", true).order("position"),
      context.supabase.from("calls").select("*").eq("is_private", true).order("scheduled_at", { nullsFirst: false }),
    ]);
    return {
      priorities: priorities.data ?? [],
      expenses: expenses.data ?? [],
      pawn: pawn.data ?? [],
      tasks: tasks.data ?? [],
      grocery: grocery.data ?? [],
      calls: calls.data ?? [],
    };
  });

// ---------- Set is_private on any owned item ----------
const ItemKind = z.enum(["priorities", "expenses", "pawn_items", "tasks", "grocery_items", "calls"]);

export const setItemPrivate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: ItemKind,
        id: z.string().uuid(),
        is_private: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from(data.kind)
      .update({ is_private: data.is_private })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Vault lock (optional PIN) ----------
export const getVaultLock = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("vault_pins")
      .select("pin_hash")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { hasPin: !!data?.pin_hash };
  });

async function hashPin(pin: string): Promise<string> {
  const enc = new TextEncoder().encode(`planit-vault::${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const setVaultPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ pin: z.string().min(4).max(64).nullable() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const hash = data.pin ? await hashPin(data.pin) : null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (hash === null) {
      const { error } = await supabaseAdmin
        .from("vault_pins")
        .delete()
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("vault_pins")
        .upsert({ user_id: context.userId, pin_hash: hash, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const verifyVaultPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ pin: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("vault_pins")
      .select("pin_hash")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!row?.pin_hash) return { ok: true };
    const hash = await hashPin(data.pin);
    return { ok: hash === row.pin_hash };
  });