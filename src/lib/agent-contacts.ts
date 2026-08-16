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
  /** Custom profiles come from the agent_contacts table and are editable. */
  custom?: boolean;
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

export type AgentContactRow = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
};

export function rowToAgentContact(row: AgentContactRow): AgentContact {
  return {
    id: row.id,
    name: row.name,
    role: row.role || "Custom contact profile",
    phone: row.phone || "",
    phoneDisplay: row.phone ? formatPhone(row.phone) : "",
    email: row.email || "",
    custom: true,
  };
}

/** Built-in profiles first, then the user's saved custom profiles. */
export function mergeAgentContacts(rows: AgentContactRow[] | undefined): AgentContact[] {
  return [...AGENT_CONTACTS, ...(rows ?? []).map(rowToAgentContact)];
}

const STORAGE_KEY = "planit.agent-contact";

export function resolveAgentContact(
  id: string | null | undefined,
  extra: AgentContact[] = [],
): AgentContact {
  return (
    [...AGENT_CONTACTS, ...extra].find((c) => c.id === id) ?? AGENT_CONTACTS[0]!
  );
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
