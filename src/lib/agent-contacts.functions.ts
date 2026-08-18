import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const contactInput = z.object({
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().max(120).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  sort_order: z.number().int().min(0).max(999).optional(),
  agent_id: z.string().trim().max(120).optional().or(z.literal("")),
  voice_id: z.string().trim().max(120).optional().or(z.literal("")),
  first_message: z.string().trim().max(500).optional().or(z.literal("")),
  prompt_extra: z.string().max(20000).optional().or(z.literal("")),
  prompt_override: z.string().max(60000).optional().or(z.literal("")),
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
        agent_id: data.agent_id || null,
        voice_id: data.voice_id || null,
        first_message: data.first_message || null,
        prompt_extra: data.prompt_extra || null,
        prompt_override: data.prompt_override || null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    const { syncProfileAgent } = await import("@/lib/agent-profile-sync.server");
    const sync = await syncProfileAgent(context.userId, row as never);
    return { ...(row as Record<string, unknown>), sync };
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
      agent_id?: string | null;
      voice_id?: string | null;
      first_message?: string | null;
      prompt_extra?: string | null;
      prompt_override?: string | null;
    } = {};
    if (patch.name !== undefined) clean.name = patch.name;
    if (patch.role !== undefined) clean.role = patch.role || null;
    if (patch.phone !== undefined) clean.phone = patch.phone || null;
    if (patch.email !== undefined) clean.email = patch.email || null;
    if (patch.sort_order !== undefined) clean.sort_order = patch.sort_order;
    if (patch.agent_id !== undefined) clean.agent_id = patch.agent_id || null;
    if (patch.voice_id !== undefined) clean.voice_id = patch.voice_id || null;
    if (patch.first_message !== undefined) clean.first_message = patch.first_message || null;
    if (patch.prompt_extra !== undefined) clean.prompt_extra = patch.prompt_extra || null;
    if (patch.prompt_override !== undefined)
      clean.prompt_override = patch.prompt_override || null;
    const { data: row, error } = await context.supabase
      .from("agent_contacts")
      .update(clean)
      .eq("id", id)
      .eq("user_id", context.userId)
      .select(
        "id, name, role, phone, email, agent_id, voice_id, first_message, prompt_extra, prompt_override",
      )
      .single();
    if (error) throw new Error(error.message);
    const { syncProfileAgent } = await import("@/lib/agent-profile-sync.server");
    const sync = await syncProfileAgent(context.userId, row as never);
    return { ok: true, sync };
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

/** ElevenLabs voices available for the per-profile voice picker. */

/**
 * Pull the live system prompt off a profile's ElevenLabs agent so the user can
 * review it before saving it as that profile's own default prompt.
 */
export const importProfilePrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("agent_contacts")
      .select("id, name, agent_id")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .single();
    if (error) throw new Error(error.message);
    const agentId = (row as { agent_id: string | null }).agent_id?.trim();
    if (!agentId) throw new Error("Add an ElevenLabs agent ID to this profile first.");
    const { fetchAgentPrompt } = await import("@/lib/agent-profile-sync.server");
    const prompt = await fetchAgentPrompt(agentId);
    return { agent_id: agentId, prompt, length: prompt.length };
  });

export const listAgentVoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { listVoices } = await import("@/lib/agent-profile-sync.server");
    return await listVoices();
  });

/** Republish every profile that has an ElevenLabs agent attached. */
export const syncAgentProfiles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { syncAllProfileAgents } = await import("@/lib/agent-profile-sync.server");
    return await syncAllProfileAgents(context.userId);
  });
