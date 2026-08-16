import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const ProfileSchema = z.object({
  full_name: z.string().trim().max(120).nullable().optional(),
  preferred_name: z.string().trim().max(80).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  birthday: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  timezone: z.string().trim().max(80).nullable().optional(),
  pronouns: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

const LOOK_IDS = ["atlas", "juniper", "orion", "aurora"] as const;

export const setAssistantLook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ look: z.enum(LOOK_IDS) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .upsert({ user_id: context.userId, assistant_look: data.look }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return { ok: true, look: data.look };
  });

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return data;
    // Backfill row if trigger didn't run (e.g. legacy user).
    const { data: created, error: insErr } = await context.supabase
      .from("profiles")
      .insert({ user_id: context.userId, email: (context.claims as any)?.email ?? null })
      .select()
      .single();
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
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

const SidebarLayoutSchema = z.object({
  order: z.object({
    workspace: z.array(z.string().max(200)).max(200),
    categories: z.array(z.string().max(200)).max(200),
  }),
  pinned: z.array(z.string().max(200)).max(200),
});

export const getSidebarLayout = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("sidebar_layout")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const parsed = SidebarLayoutSchema.safeParse(data?.sidebar_layout);
    return parsed.success ? parsed.data : null;
  });

export const saveSidebarLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SidebarLayoutSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .upsert({ user_id: context.userId, sidebar_layout: data }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
