import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const ProfileSchema = z.object({
  full_name: z.string().trim().max(120).nullable().optional(),
  preferred_name: z.string().trim().max(80).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  timezone: z.string().trim().max(80).nullable().optional(),
  pronouns: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles").select("*").eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return data;
    // Backfill row if trigger didn't run (e.g. legacy user).
    const { data: created, error: insErr } = await context.supabase
      .from("profiles")
      .insert({ user_id: context.userId, email: (context.claims as any)?.email ?? null })
      .select().single();
    if (insErr) throw new Error(insErr.message);
    return created;
  });

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ProfileSchema.parse(d))
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) patch[k] = v === "" ? null : v;
    }
    const { data: row, error } = await context.supabase
      .from("profiles")
      .upsert({ user_id: context.userId, ...patch }, { onConflict: "user_id" })
      .select().single();
    if (error) throw new Error(error.message);
    return row;
  });