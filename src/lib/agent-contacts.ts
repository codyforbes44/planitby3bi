/**
 * Agent contact profiles. The voice header lets the user switch between
 * these identities; the active one is threaded into the ElevenLabs session
 * as dynamic variables so the agent references the right phone/email.
 */
export type AgentContact = {
  id: string;
  name: string;
  role: string;
  phone: string;
  phoneDisplay: string;
  email: string;
};

export const AGENT_CONTACTS: AgentContact[] = [
  {
    id: "jessica",
    name: "Jessica",
    role: "plan.It voice assistant",
    phone: "+18175338844",
    phoneDisplay: "+1 (817) 533-8844",
    email: "planit.cron@gmail.com",
  },
  {
    id: "cody",
    name: "Cody Forbes",
    role: "Account owner · escalation",
    phone: "+18175338844",
    phoneDisplay: "+1 (817) 533-8844",
    email: "codyforbes@gmail.com",
  },
];

export const DEFAULT_AGENT_CONTACT = AGENT_CONTACTS[0]!.id;

const STORAGE_KEY = "planit.agent-contact";

export function resolveAgentContact(id: string | null | undefined): AgentContact {
  return AGENT_CONTACTS.find((c) => c.id === id) ?? AGENT_CONTACTS[0]!;
}

export function readStoredAgentContact(): string {
  if (typeof window === "undefined") return DEFAULT_AGENT_CONTACT;
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_AGENT_CONTACT;
  } catch {
    return DEFAULT_AGENT_CONTACT;
  }
}

export function storeAgentContact(id: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {}
}
