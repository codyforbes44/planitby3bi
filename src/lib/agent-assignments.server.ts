/**
 * Per-user ElevenLabs agent resolution.
 *
 * Admins can assign a dedicated agent (and optionally a dedicated telephony
 * number) to individual subscribed users so voice load can be spread across
 * several agents as the user base grows. Everything falls back to the default
 * platform agent when no active assignment exists.
 *
 * Server-only: reads the assignment table with the service-role client.
 */
import { agentId, platformAgentId, platformPhoneNumberId } from "@/lib/agent-config";

export type ResolvedAgent = {
  /** null when neither an assignment nor a platform default agent exists. */
  agentId: string | null;
  phoneNumberId: string | null;
  label: string | null;
  assigned: boolean;
};

/** Agent + phone number that should serve this user. Never throws. */
export async function resolveAgentForUser(userId: string | null | undefined): Promise<ResolvedAgent> {
  const fallback: ResolvedAgent = {
    agentId: platformAgentId(),
    phoneNumberId: platformPhoneNumberId(),
    label: null,
    assigned: false,
  };
  if (!userId) return fallback;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("agent_assignments")
      .select("agent_id, phone_number_id, label")
      .eq("user_id", userId)
      .eq("active", true)
      .maybeSingle();
    if (error || !data?.agent_id) return fallback;
    return {
      agentId: data.agent_id,
      phoneNumberId: data.phone_number_id ?? fallback.phoneNumberId,
      label: data.label ?? null,
      assigned: true,
    };
  } catch {
    return fallback;
  }
}

const NO_AGENT =
  "No voice agent is assigned to this account yet. An administrator can assign one in Admin → Agents.";

/**
 * Same as `resolveAgentForUser` but guarantees an agent id. Use this wherever a
 * missing agent must surface as a clear error instead of silently borrowing
 * another account's agent.
 */
export async function requireAgentForUser(
  userId: string | null | undefined,
): Promise<{ agentId: string; phoneNumberId: string | null; label: string | null; assigned: boolean }> {
  const resolved = await resolveAgentForUser(userId);
  if (!resolved.agentId) throw new Error(NO_AGENT);
  return { ...resolved, agentId: resolved.agentId };
}

/**
 * Every agent that must receive the canonical tool + prompt sync: the default
 * platform agent plus each distinct actively-assigned agent.
 */
export async function syncTargetAgentIds(): Promise<string[]> {
  return (await syncTargets()).map((t) => t.agentId);
}

export type SyncTarget = { agentId: string; userId: string | null };

/**
 * Sync targets paired with the user they serve, so each assigned agent can be
 * published with that user's own prompt, personality and enabled tools. The
 * default platform agent has no owner (userId null) and gets the base config.
 */
export async function syncTargets(): Promise<SyncTarget[]> {
  // Assigned agents come first so each one is published with its *owner's*
  // prompt, personality and tools — never with the neutral platform config.
  const out: SyncTarget[] = [];
  const seen = new Set<string>();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("agent_assignments")
      .select("agent_id, user_id")
      .eq("active", true);
    for (const row of data ?? []) {
      if (!row.agent_id || seen.has(row.agent_id)) continue;
      seen.add(row.agent_id);
      out.push({ agentId: row.agent_id, userId: row.user_id ?? null });
    }
    // Agent contact profiles (e.g. "Nova") point at their own ElevenLabs
    // agent. They must receive the same tool + knowledge sync as the owner's
    // primary agent, otherwise a profile drifts behind on new capabilities.
    const { data: profiles } = await supabaseAdmin
      .from("agent_contacts")
      .select("agent_id, user_id");
    for (const row of profiles ?? []) {
      const id = row.agent_id?.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ agentId: id, userId: row.user_id ?? null });
    }
  } catch {
    /* fall back to the platform agent only */
  }
  const platform = platformAgentId() ?? (out.length ? null : agentId());
  if (platform && !seen.has(platform)) {
    out.push({ agentId: platform, userId: null });
  }
  return out;
}
