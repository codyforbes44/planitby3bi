/**
 * Assistant identity (name / phone / email) is per user, never global.
 *
 * "Jessica" is the admin account's own assistant persona, stored in that
 * user's `agent_settings` + `agent_assignments` rows. Every other account gets
 * the neutral platform persona below until they name their own assistant in
 * Agent Studio.
 */
export const DEFAULT_PERSONA_NAME = "Plan.It Assistant";
export const DEFAULT_PERSONA_ROLE = "plan.It voice assistant";

export type AgentIdentity = {
  /** Display name the assistant introduces itself with. */
  name: string;
  role: string;
  /** E.164 number the assistant calls from, or "" when none is assigned. */
  phone: string;
  phoneDisplay: string;
  /** Mailbox the assistant answers from, or "" when none is assigned. */
  email: string;
  /** True when this identity came from the user's own configuration. */
  personalized: boolean;
};

/** Pretty-print a US-style number; falls back to the raw string. */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw;
}

export function buildAgentIdentity(input: {
  name?: string | null;
  role?: string | null;
  phone?: string | null;
  email?: string | null;
}): AgentIdentity {
  const name = input.name?.trim() || DEFAULT_PERSONA_NAME;
  const phone = input.phone?.trim() || "";
  return {
    name,
    role: input.role?.trim() || DEFAULT_PERSONA_ROLE,
    phone,
    phoneDisplay: phone ? formatPhone(phone) : "",
    email: input.email?.trim() || "",
    personalized: name !== DEFAULT_PERSONA_NAME,
  };
}

export const PLATFORM_IDENTITY: AgentIdentity = buildAgentIdentity({});

/** "— Jessica, your plan.It assistant" for the resolved identity. */
export function signOff(identity: AgentIdentity): string {
  return `— ${identity.name}, your plan.It assistant`;
}
