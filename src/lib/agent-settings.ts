/**
 * Client-safe types + presentation helpers for user-editable agent settings
 * (system prompt, personality, tools, knowledge base, custom variables).
 */
import { DISPATCHER_TOOLS, SLACK_BLOCKED_TOOLS } from "@/lib/agent-catalog";

export type AgentSettings = {
  persona_name: string | null;
  personality: string | null;
  tone: string | null;
  verbosity: string | null;
  first_message: string | null;
  prompt_extra: string | null;
  prompt_override: string | null;
  disabled_tools: string[];
  variables: Record<string, string>;
};

export type AgentKnowledgeRow = {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
  sort_order: number;
  updated_at?: string;
};

export const EMPTY_AGENT_SETTINGS: AgentSettings = {
  persona_name: null,
  personality: null,
  tone: null,
  verbosity: null,
  first_message: null,
  prompt_extra: null,
  prompt_override: null,
  disabled_tools: [],
  variables: {},
};

export const TONE_OPTIONS = [
  "Warm and personable",
  "Calm and professional",
  "Direct and efficient",
  "Upbeat and encouraging",
  "Dry and witty",
] as const;

export const VERBOSITY_OPTIONS = [
  "Very brief — one or two sentences",
  "Balanced — short answers with the key details",
  "Thorough — walk me through the details",
] as const;

/** Groups used by the tool picker UI. Order matters for display. */
export const TOOL_GROUPS: { label: string; match: (t: string) => boolean }[] = [
  { label: "Reads & overview", match: (t) => t.startsWith("list_") || t === "get_profile" || t === "find_item" },
  { label: "Documents", match: (t) => t.includes("document") },
  { label: "Tasks & priorities", match: (t) => t.includes("task") || t.includes("priority") },
  { label: "Appointments & scheduling", match: (t) => t.includes("appointment") || t.startsWith("schedule_item") },
  { label: "Expenses", match: (t) => t.includes("expense") },
  { label: "Grocery", match: (t) => t.includes("grocery") },
  { label: "Calls & contacts", match: (t) => t.includes("call") || t.includes("contact") },
  { label: "Vault & privacy", match: (t) => t.includes("vault") || t === "set_item_private" },
  { label: "Appearance & profile", match: (t) => t.includes("look") || t === "update_profile" },
  { label: "Slack & commands", match: (t) => t.includes("slack") || t.endsWith("_command") },
  { label: "Admin", match: (t) => t.startsWith("admin_") },
];

export function groupedTools(): { label: string; tools: string[] }[] {
  const seen = new Set<string>();
  const groups = TOOL_GROUPS.map(({ label, match }) => {
    const tools = DISPATCHER_TOOLS.filter((t) => !seen.has(t) && match(t));
    for (const t of tools) seen.add(t);
    return { label, tools: [...tools] };
  }).filter((g) => g.tools.length > 0);
  const rest = DISPATCHER_TOOLS.filter((t) => !seen.has(t));
  if (rest.length) groups.push({ label: "Other", tools: [...rest] });
  return groups;
}

/** Tools that are never available over Slack, regardless of user settings. */
export function isSlackBlocked(tool: string): boolean {
  return SLACK_BLOCKED_TOOLS.has(tool);
}
