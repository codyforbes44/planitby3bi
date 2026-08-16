import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const LOOKS_BUCKET = "assistant-looks";

const ACCENTS = ["primary", "accent", "secondary"] as const;

export const listCustomLooks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("assistant_looks")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    const withUrls = await Promise.all(
      rows.map(async (row: any) => {
        const { data: signed } = await context.supabase.storage
          .from(LOOKS_BUCKET)
          .createSignedUrl(row.storage_path, 60 * 60 * 12);
        return { ...row, image_url: signed?.signedUrl ?? "" };
      }),
    );
    return withUrls;
  });

export const createCustomLook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(60),
        tagline: z.string().trim().max(120).optional(),
        accent: z.enum(ACCENTS).default("primary"),
        storage_path: z.string().min(1).max(400),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!data.storage_path.startsWith(`${context.userId}/`)) {
      throw new Error("Invalid storage path");
    }
    const { data: row, error } = await context.supabase
      .from("assistant_looks")
      .insert({
        user_id: context.userId,
        name: data.name,
        tagline: data.tagline || null,
        accent: data.accent,
        storage_path: data.storage_path,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateCustomLook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        name: z.string().trim().min(1).max(60).optional(),
        tagline: z.string().trim().max(120).nullable().optional(),
        accent: z.enum(ACCENTS).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase
      .from("assistant_looks")
      .update(patch)
      .eq("id", id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCustomLook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("assistant_looks")
      .select("storage_path")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (row?.storage_path) {
      await context.supabase.storage.from(LOOKS_BUCKET).remove([row.storage_path]);
    }
    const { error } = await context.supabase
      .from("assistant_looks")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
