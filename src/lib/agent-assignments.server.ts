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
import { agentId, agentPhoneNumberId } from "@/lib/agent-config";

export type ResolvedAgent = {
  agentId: string;
  phoneNumberId: string;
  label: string | null;
  assigned: boolean;
};

/** Agent + phone number that should serve this user. Never throws. */
export async function resolveAgentForUser(userId: string | null | undefined): Promise<ResolvedAgent> {
  const fallback: ResolvedAgent = {
    agentId: agentId(),
    phoneNumberId: agentPhoneNumberId(),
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

/**
 * Every agent that must receive the canonical tool + prompt sync: the default
 * platform agent plus each distinct actively-assigned agent.
 */
export async function syncTargetAgentIds(): Promise<string[]> {
  const ids = new Set<string>([agentId()]);
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("agent_assignments")
      .select("agent_id")
      .eq("active", true);
    for (const row of data ?? []) if (row.agent_id) ids.add(row.agent_id);
  } catch {
    /* fall back to the default agent only */
  }
  return Array.from(ids);
}
