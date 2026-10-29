/**
 * Publish an agent contact profile to its own ElevenLabs agent.
 *
 * Each profile can point at a specific ElevenLabs agent id and voice id. The
 * published prompt = the user's default prompt (Agent Studio / prompt override
 * plus personality, variables and knowledge) + a profile identity block +
 * the profile's own extra instructions.
 */
import { renderSystemPrompt, loadAgentConfig, type AgentConfig } from "@/lib/agent-settings.server";

export type ProfileRow = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  agent_id: string | null;
  voice_id: string | null;
  first_message: string | null;
  prompt_extra: string | null;
  /** Full base prompt for this profile; overrides the shared default prompt. */
  prompt_override?: string | null;
};

/** Identity + per-profile instructions appended to the shared default prompt. */
export function profilePromptFor(row: ProfileRow, config: AgentConfig): string {
  const override = row.prompt_override?.trim();
  const base = renderSystemPrompt("voice", override
    ? { ...config, settings: { ...config.settings, prompt_override: override } }
    : config);
  const lines = [`- Your name is ${row.name}. Introduce yourself with it.`];
  if (row.role) lines.push(`- Your role: ${row.role}.`);
  if (row.phone) lines.push(`- Callback number: ${row.phone}.`);
  if (row.email) lines.push(`- Contact mailbox: ${row.email}.`);
  let out = `${base}\n\nPROFILE IDENTITY (this specific agent profile — always honour it)\n${lines.join("\n")}`;
  if (row.prompt_extra?.trim()) {
    out += `\n\nPROFILE INSTRUCTIONS (highest priority for this profile)\n${row.prompt_extra.trim()}`;
  }
  return out;
}

async function el(path: string, init: RequestInit) {
  const apiKey = process.env["ELEVENLABS_API_KEY"];
  if (!apiKey) throw new Error("ElevenLabs is not connected to this project");
  const res = await fetch(`https://api.elevenlabs.io${path}`, {
    ...init,
    headers: {
      "xi-api-key": apiKey,
      "content-type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

/** List the workspace's ElevenLabs voices for the profile voice picker. */
export async function listVoices(): Promise<{ voice_id: string; name: string }[]> {
  const res = await el("/v1/voices", { method: "GET" });
  if (!res.ok) return [];
  const voices = (res.body as any)?.voices ?? [];
  return voices
    .map((v: any) => ({ voice_id: String(v.voice_id), name: String(v.name ?? v.voice_id) }))
    .slice(0, 200);
}

/** Read the live system prompt off an ElevenLabs agent. */
export async function fetchAgentPrompt(agentId: string): Promise<string> {
  const res = await el(`/v1/convai/agents/${agentId.trim()}`, { method: "GET" });
  if (!res.ok) {
    throw new Error(
      `ElevenLabs returned ${res.status}: ${JSON.stringify(res.body).slice(0, 300)}`,
    );
  }
  const prompt = (res.body as any)?.conversation_config?.agent?.prompt?.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new Error("That agent has no system prompt set in ElevenLabs.");
  }
  return prompt;
}

/** Shared by profile saves and workspace/cron syncs so personalization cannot diverge. */
export function profileAgentPatch(row: ProfileRow, cfg: AgentConfig, toolIds?: string[]) {
  return {
    conversation_config: {
      agent: {
        prompt: {
          prompt: profilePromptFor(row, cfg),
          ...(toolIds ? { tool_ids: toolIds } : {}),
        },
        first_message:
          row.first_message?.trim() ||
          cfg.settings.first_message ||
          `Hi, this is ${row.name}. How can I help?`,
        language: "en",
      },
      ...(row.voice_id?.trim()
        ? { tts: { voice_id: row.voice_id.trim() } }
        : {}),
    },
  };
}

/** Push one profile's prompt/voice/greeting to its ElevenLabs agent. */
export async function syncProfileAgent(
  userId: string,
  row: ProfileRow,
  config?: AgentConfig,
): Promise<{ synced: boolean; reason?: string; status?: number }> {
  if (!row.agent_id?.trim()) return { synced: false, reason: "no agent id on profile" };
  const cfg = config ?? (await loadAgentConfig(userId));
  const patch = profileAgentPatch(row, cfg);
  try {
    const res = await el(`/v1/convai/agents/${row.agent_id.trim()}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return res.ok
      ? { synced: true, status: res.status }
      : { synced: false, status: res.status, reason: JSON.stringify(res.body).slice(0, 400) };
  } catch (e) {
    return { synced: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

/** Republish every profile of a user that has an agent id attached. */
export async function syncAllProfileAgents(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("agent_contacts")
    .select(
      "id, name, role, phone, email, agent_id, voice_id, first_message, prompt_extra, prompt_override",
    )
    .eq("user_id", userId);
  const rows = ((data ?? []) as ProfileRow[]).filter((r) => r.agent_id?.trim());
  if (!rows.length) return [];
  const config = await loadAgentConfig(userId);
  const out: { id: string; name: string; synced: boolean; reason?: string }[] = [];
  for (const row of rows) {
    const res = await syncProfileAgent(userId, row, config);
    out.push({ id: row.id, name: row.name, synced: res.synced, ...(res.reason ? { reason: res.reason } : {}) });
  }
  return out;
}
