/**
 * Agent contact profiles.
 *
 * There are no globally hardcoded identities: the built-in profiles are derived
 * from the signed-in user's own assistant identity (Agent Studio settings /
 * their admin-assigned agent) plus their own account, and custom profiles come
 * from their `agent_contacts` rows.
 */
import {
  buildAgentIdentity,
  formatPhone,
  PLATFORM_IDENTITY,
  type AgentIdentity,
} from "@/lib/agent-identity";

export { formatPhone };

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

export type AgentOwner = { name: string; email: string };

export const DEFAULT_AGENT_CONTACT = "assistant";

/** Assistant + account-owner profiles for one specific user. */
export function builtinAgentContacts(
  identity: AgentIdentity | null | undefined,
  owner?: AgentOwner | null,
): AgentContact[] {
  const id = identity ?? PLATFORM_IDENTITY;
  const out: AgentContact[] = [
    {
      id: DEFAULT_AGENT_CONTACT,
      name: id.name,
      role: id.role,
      phone: id.phone,
      phoneDisplay: id.phoneDisplay,
      email: id.email,
    },
  ];
  if (owner?.email) {
    out.push({
      id: "owner",
      name: owner.name || owner.email,
      role: "Account owner · escalation",
      phone: id.phone,
      phoneDisplay: id.phoneDisplay,
      email: owner.email,
    });
  }
  return out;
}

export type AgentContactRow = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  agent_id?: string | null;
  voice_id?: string | null;
  first_message?: string | null;
  prompt_extra?: string | null;
  prompt_override?: string | null;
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

/** The user's built-in profiles first, then their saved custom profiles. */
export function mergeAgentContacts(
  rows: AgentContactRow[] | undefined,
  builtins: AgentContact[],
): AgentContact[] {
  return [...builtins, ...(rows ?? []).map(rowToAgentContact)];
}

const STORAGE_KEY = "planit.agent-contact";
const DEFAULT_KEY = "planit.agent-contact.default";

export function resolveAgentContact(
  id: string | null | undefined,
  all: AgentContact[],
): AgentContact {
  const list = all.length ? all : builtinAgentContacts(PLATFORM_IDENTITY);
  return list.find((c) => c.id === id) ?? list[0]!;
}

export function readStoredAgentContact(): string {
  if (typeof window === "undefined") return DEFAULT_AGENT_CONTACT;
  try {
    return (
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(DEFAULT_KEY) ??
      DEFAULT_AGENT_CONTACT
    );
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

/** The profile the assistant opens with on every device/session. */
export function readDefaultAgentContact(): string {
  if (typeof window === "undefined") return DEFAULT_AGENT_CONTACT;
  try {
    return window.localStorage.getItem(DEFAULT_KEY) ?? DEFAULT_AGENT_CONTACT;
  } catch {
    return DEFAULT_AGENT_CONTACT;
  }
}

export function storeDefaultAgentContact(id: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEFAULT_KEY, id);
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {}
}

/** Identity type re-export so components need one import. */
export type { AgentIdentity };
export { buildAgentIdentity };
