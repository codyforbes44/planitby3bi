import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const settingsInput = z.object({
  persona_name: z.string().trim().max(80).nullish(),
  personality: z.string().trim().max(4000).nullish(),
  tone: z.string().trim().max(200).nullish(),
  verbosity: z.string().trim().max(200).nullish(),
  first_message: z.string().trim().max(500).nullish(),
  prompt_extra: z.string().max(20000).nullish(),
  prompt_override: z.string().max(40000).nullish(),
  disabled_tools: z.array(z.string().max(80)).nullish(),
  variables: z.record(z.string().max(80), z.string().max(2000)).nullish(),
});

const knowledgeInput = z.object({
  title: z.string().trim().max(160),
  content: z.string().max(40000),
  enabled: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

/** Current settings + knowledge entries + the default prompt for reference. */
export const getAgentSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadAgentConfig, renderSystemPrompt, allowedTools } = await import(
      "@/lib/agent-settings.server"
    );
    const { buildSystemPrompt } = await import("@/lib/agent-catalog");
    const config = await loadAgentConfig(context.userId);
    return {
      settings: config.settings,
      knowledge: config.knowledge,
      defaultPrompt: buildSystemPrompt("voice"),
      composed: {
        voice: renderSystemPrompt("voice", config),
        slack: renderSystemPrompt("slack", config),
      },
      toolCounts: {
        voice: allowedTools("voice", config).length,
        slack: allowedTools("slack", config).length,
      },
    };
  });

export const saveAgentSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => settingsInput.parse(d))
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = { user_id: context.userId };
    const text = (v: unknown) => {
      const s = typeof v === "string" ? v.trim() : "";
      return s ? s : null;
    };
    if (data.persona_name !== undefined) patch.persona_name = text(data.persona_name);
    if (data.personality !== undefined) patch.personality = text(data.personality);
    if (data.tone !== undefined) patch.tone = text(data.tone);
    if (data.verbosity !== undefined) patch.verbosity = text(data.verbosity);
    if (data.first_message !== undefined) patch.first_message = text(data.first_message);
    if (data.prompt_extra !== undefined) patch.prompt_extra = text(data.prompt_extra);
    if (data.prompt_override !== undefined) patch.prompt_override = text(data.prompt_override);
    if (data.disabled_tools !== undefined) patch.disabled_tools = data.disabled_tools ?? [];
    if (data.variables !== undefined) {
      const clean = Object.fromEntries(
        Object.entries(data.variables ?? {}).filter(([k, v]) => k.trim() && String(v).trim()),
      );
      patch.variables = clean;
    }
    const { error } = await context.supabase
      .from("agent_settings")
      .upsert(patch as never, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    // Push the new prompt/tools to this user's own ElevenLabs voice agent right
    // away so voice and the in-app chatbot match Slack without waiting for the
    // cron. Scoped to the caller so one user's edit never republishes another
    // account's agent; users without a dedicated agent simply get no-op sync.
    let synced = false;
    try {
      const token = process.env["AGENT_SYNC_ADMIN_TOKEN"];
      const { publicBaseUrl } = await import("@/lib/agent-config");
      if (token) {
        const url = `${publicBaseUrl()}/api/public/agent-sync?user=${encodeURIComponent(context.userId)}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        synced = res.ok;
      }
    } catch {
      /* cron will pick it up */
    }
    return { ok: true as const, synced };
  });

export const createAgentKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => knowledgeInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("agent_knowledge")
      .insert({
        user_id: context.userId,
        title: data.title || "Untitled note",
        content: data.content,
        enabled: data.enabled ?? true,
        sort_order: data.sort_order ?? 0,
      })
      .select("id, title, content, enabled, sort_order, updated_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAgentKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    knowledgeInput.partial().extend({ id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const clean: Record<string, unknown> = {};
    if (patch.title !== undefined) clean.title = patch.title || "Untitled note";
    if (patch.content !== undefined) clean.content = patch.content;
    if (patch.enabled !== undefined) clean.enabled = patch.enabled;
    if (patch.sort_order !== undefined) clean.sort_order = patch.sort_order;
    const { error } = await context.supabase
      .from("agent_knowledge")
      .update(clean as never)
      .eq("id", id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const deleteAgentKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("agent_knowledge")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
