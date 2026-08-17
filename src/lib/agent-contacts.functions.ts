import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const contactInput = z.object({
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().max(120).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  sort_order: z.number().int().min(0).max(999).optional(),
});

export const listAgentContacts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("agent_contacts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createAgentContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => contactInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("agent_contacts")
      .insert({
        user_id: context.userId,
        name: data.name,
        role: data.role || null,
        phone: data.phone || null,
        email: data.email || null,
        sort_order: data.sort_order ?? 0,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAgentContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    contactInput.partial().extend({ id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const clean: {
      name?: string;
      role?: string | null;
      phone?: string | null;
      email?: string | null;
      sort_order?: number;
    } = {};
    if (patch.name !== undefined) clean.name = patch.name;
    if (patch.role !== undefined) clean.role = patch.role || null;
    if (patch.phone !== undefined) clean.phone = patch.phone || null;
    if (patch.email !== undefined) clean.email = patch.email || null;
    if (patch.sort_order !== undefined) clean.sort_order = patch.sort_order;
    const { error } = await context.supabase
      .from("agent_contacts")
      .update(clean)
      .eq("id", id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAgentContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("agent_contacts")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * The signed-in user's own assistant identity plus their account details, so
 * the UI can render built-in contact profiles without any hardcoded persona.
 */
export const getMyAgentIdentity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { resolveAgentIdentity } = await import("@/lib/agent-identity.server");
    const identity = await resolveAgentIdentity(context.userId);
    const claims = context.claims as any;
    const email = claims?.email ?? "";
    const name =
      claims?.user_metadata?.full_name || claims?.user_metadata?.name || email;
    return { identity, owner: { name: String(name || ""), email: String(email) } };
  });
