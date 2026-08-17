/**
 * Server-side loading + composition of user-editable agent configuration.
 *
 * Every channel (ElevenLabs voice, in-app chat, Slack) composes its system
 * prompt through `composeSystemPrompt` so a user's personality, extra
 * instructions, custom variables and knowledge base entries apply everywhere,
 * and `allowedTools` so their disabled tools are never offered.
 */
import { buildSystemPrompt, DISPATCHER_TOOLS, slackTools, type AgentChannel } from "@/lib/agent-catalog";
import { EMPTY_AGENT_SETTINGS, type AgentKnowledgeRow, type AgentSettings } from "@/lib/agent-settings";

export type AgentConfig = {
  settings: AgentSettings;
  knowledge: AgentKnowledgeRow[];
};

function normalizeSettings(row: any): AgentSettings {
  if (!row) return { ...EMPTY_AGENT_SETTINGS };
  const vars = row.variables && typeof row.variables === "object" && !Array.isArray(row.variables)
    ? Object.fromEntries(Object.entries(row.variables).map(([k, v]) => [k, String(v ?? "")]))
    : {};
  return {
    persona_name: row.persona_name ?? null,
    personality: row.personality ?? null,
    tone: row.tone ?? null,
    verbosity: row.verbosity ?? null,
    first_message: row.first_message ?? null,
    prompt_extra: row.prompt_extra ?? null,
    prompt_override: row.prompt_override ?? null,
    disabled_tools: Array.isArray(row.disabled_tools) ? row.disabled_tools.map(String) : [],
    variables: vars,
  };
}

/** Load a user's agent configuration. Never throws — falls back to defaults. */
export async function loadAgentConfig(userId: string | null | undefined): Promise<AgentConfig> {
  const empty: AgentConfig = { settings: { ...EMPTY_AGENT_SETTINGS }, knowledge: [] };
  if (!userId) return empty;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: settings }, { data: knowledge }] = await Promise.all([
      supabaseAdmin.from("agent_settings").select("*").eq("user_id", userId).maybeSingle(),
      supabaseAdmin
        .from("agent_knowledge")
        .select("id, title, content, enabled, sort_order, updated_at")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);
    return {
      settings: normalizeSettings(settings),
      knowledge: (knowledge ?? []) as AgentKnowledgeRow[],
    };
  } catch {
    return empty;
  }
}

/** Personality / variables / knowledge blocks appended to the base prompt. */
export function customizationBlocks(config: AgentConfig): string {
  const { settings, knowledge } = config;
  const out: string[] = [];
  const persona: string[] = [];
  if (settings.persona_name) persona.push(`- Your name is ${settings.persona_name}. Introduce yourself with it.`);
  if (settings.tone) persona.push(`- Tone: ${settings.tone}.`);
  if (settings.verbosity) persona.push(`- Answer length: ${settings.verbosity}.`);
  if (settings.personality) persona.push(`- Personality notes: ${settings.personality}`);
  if (settings.first_message) persona.push(`- Preferred opening line: "${settings.first_message}"`);
  if (persona.length) out.push(`PERSONALITY (set by the user — always honour it)\n${persona.join("\n")}`);

  const vars = Object.entries(settings.variables).filter(([k, v]) => k.trim() && String(v).trim());
  if (vars.length) {
    out.push(
      `USER VARIABLES (facts the user wants you to know and use)\n${vars
        .map(([k, v]) => `- ${k}: ${v}`)
        .join("\n")}`,
    );
  }

  const active = knowledge.filter((k) => k.enabled && k.content.trim());
  if (active.length) {
    out.push(
      `KNOWLEDGE BASE (user-provided reference material — prefer it over guessing)\n${active
        .map((k) => `## ${k.title}\n${k.content.trim()}`)
        .join("\n\n")}`,
    );
  }

  if (settings.prompt_extra?.trim()) {
    out.push(`ADDITIONAL INSTRUCTIONS FROM THE USER (these take precedence over style guidance above)\n${settings.prompt_extra.trim()}`);
  }
  return out.length ? `\n\n${out.join("\n\n")}` : "";
}

/** Full system prompt for a channel, with the user's customizations applied. */
export function renderSystemPrompt(channel: AgentChannel, config: AgentConfig): string {
  const base = config.settings.prompt_override?.trim()
    ? config.settings.prompt_override.trim()
    : buildSystemPrompt(channel);
  return `${base}${customizationBlocks(config)}`;
}

/** Convenience: load + render in one call. */
export async function composeSystemPrompt(
  channel: AgentChannel,
  userId: string | null | undefined,
): Promise<{ prompt: string; config: AgentConfig }> {
  const config = await loadAgentConfig(userId);
  return { prompt: renderSystemPrompt(channel, config), config };
}

/** Tool names available on a channel after the user's opt-outs are applied. */
export function allowedTools(channel: AgentChannel, config: AgentConfig): string[] {
  const base = channel === "slack" ? slackTools() : [...DISPATCHER_TOOLS];
  const off = new Set(config.settings.disabled_tools);
  return base.filter((t) => !off.has(t));
}
