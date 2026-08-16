import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const CONTACT_LABELS = [
  "mobile", "home", "work", "business", "billing", "support", "family", "other",
] as const;

export const listContacts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ private: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("contacts")
      .select("*")
      .is("deleted_at", null)
      .eq("is_private", !!data.private)
      .order("favorite", { ascending: false })
      .order("name");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid().optional(),
      name: z.string().min(1).max(120),
      phone: z.string().min(3).max(40),
      label: z.string().max(40).nullable().optional(),
      notes: z.string().max(2000).nullable().optional(),
      favorite: z.boolean().optional(),
      is_private: z.boolean().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { id, ...patch } = data;
      const { error } = await context.supabase.from("contacts").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true, id };
    }
    const { data: row, error } = await context.supabase
      .from("contacts")
      .insert({ ...data, user_id: context.userId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, id: row.id };
  });

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("contacts")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
