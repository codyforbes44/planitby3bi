/**
 * Server-side resolution of a user's assistant identity.
 *
 * Order of precedence: the user's own Agent Studio settings, then the agent an
 * admin assigned to them, then the neutral platform persona. Nothing here ever
 * borrows another account's persona, phone number or mailbox.
 */
import { buildAgentIdentity, PLATFORM_IDENTITY, type AgentIdentity } from "@/lib/agent-identity";

export async function resolveAgentIdentity(
  userId: string | null | undefined,
): Promise<AgentIdentity> {
  if (!userId) return PLATFORM_IDENTITY;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: settings }, { data: assignment }] = await Promise.all([
      supabaseAdmin
        .from("agent_settings")
        .select("persona_name, variables")
        .eq("user_id", userId)
        .maybeSingle(),
      supabaseAdmin
        .from("agent_assignments")
        .select("label, persona_name, persona_email, phone_number")
        .eq("user_id", userId)
        .eq("active", true)
        .maybeSingle(),
    ]);
    const vars = (settings?.variables ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    return buildAgentIdentity({
      name:
        settings?.persona_name ||
        (assignment as any)?.persona_name ||
        assignment?.label ||
        null,
      phone: str(vars["assistant_phone"]) || (assignment as any)?.phone_number || null,
      email: str(vars["assistant_email"]) || (assignment as any)?.persona_email || null,
    });
  } catch {
    return PLATFORM_IDENTITY;
  }
}

/** Sign-off line for a user's assistant, e.g. "— Jessica, your plan.It assistant". */
export async function resolveSignOff(userId: string | null | undefined): Promise<string> {
  const { signOff } = await import("@/lib/agent-identity");
  return signOff(await resolveAgentIdentity(userId));
}
