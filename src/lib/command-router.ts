/**
 * Shared command vocabulary for email subjects and voice phrases.
 *
 * One parser powers both channels so "add wf-task" typed into a subject line
 * and "add a Woody Ford task" spoken to the agent resolve to the same
 * category + verb + fields. Pure functions only — safe on client and server.
 */

export type Verb = "add" | "upd" | "del";

export type CommandCategory =
  | "task"
  | "priority"
  | "expense"
  | "appointment"
  | "grocery"
  | "contact"
  | "call"
  | "vault"
  | "document"
  | "prompt";

export type AreaOption = { slug: string; name: string };

export type ParsedCommand = {
  verb: Verb;
  category: CommandCategory;
  /** Task/document area slug when the command named one (e.g. wf -> woody-ford). */
  areaSlug: string | null;
  /** Document storage category when the command named one (e.g. document-bill). */
  docCategory: string | null;
  reimbursable: boolean;
  isPrivate: boolean;
  /** Text after the command (subject remainder) — usually the title. */
  title: string;
  /** Canonical form, e.g. "add wf-task". */
  canonical: string;
};

export const DOCUMENT_CATEGORIES = [
  "bill",
  "receipt",
  "statement",
  "insurance",
  "tax",
  "contract",
  "id",
  "medical",
  "vehicle",
  "other",
] as const;

/**
 * Subject-line code that routes an email straight into the sender's own
 * Agent Studio "Additional instructions" (system prompt) entry.
 */
export const PROMPT_CODE = "416292";

const VERBS: Record<string, Verb> = {
  add: "add",
  new: "add",
  create: "add",
  log: "add",
  upd: "upd",
  update: "upd",
  edit: "upd",
  change: "upd",
  modify: "upd",
  del: "del",
  delete: "del",
  remove: "del",
  drop: "del",
};

const CATEGORY_WORDS: Record<string, { category: CommandCategory; area?: string }> = {
  todo: { category: "task", area: "todo" },
  todos: { category: "task", area: "todo" },
  task: { category: "task" },
  tasks: { category: "task" },
  priority: { category: "priority" },
  priorities: { category: "priority" },
  focus: { category: "priority" },
  expense: { category: "expense" },
  expenses: { category: "expense" },
  appointment: { category: "appointment" },
  appointments: { category: "appointment" },
  appt: { category: "appointment" },
  event: { category: "appointment" },
  calendar: { category: "appointment" },
  grocery: { category: "grocery" },
  groceries: { category: "grocery" },
  shopping: { category: "grocery" },
  contact: { category: "contact" },
  contacts: { category: "contact" },
  call: { category: "call" },
  calls: { category: "call" },
  vault: { category: "vault" },
  note: { category: "vault" },
  notes: { category: "vault" },
  document: { category: "document" },
  documents: { category: "document" },
  doc: { category: "document" },
  docs: { category: "document" },
  file: { category: "document" },
};

const REIMBURSE_WORDS = new Set(["re", "reimbursable", "reimburse", "reimbursement", "expensable"]);
const PRIVATE_WORDS = new Set(["private", "secret", "hidden"]);
const FILLER = new Set([
  "a",
  "an",
  "the",
  "my",
  "to",
  "for",
  "on",
  "in",
  "of",
  "please",
  "item",
  "list",
  "new",
]);

/** Short codes for an area: slug, name, and the initials of the name words. */
export function areaAliases(area: AreaOption): string[] {
  const name = area.name.toLowerCase();
  const words = name.split(/[^a-z0-9]+/).filter(Boolean);
  const initials = words.length > 1 ? words.map((w) => w[0]).join("") : "";
  const out = new Set<string>([area.slug.toLowerCase(), name, name.replace(/[^a-z0-9]+/g, "")]);
  if (initials) out.add(initials);
  return [...out].filter(Boolean);
}

function resolveArea(token: string, areas: AreaOption[]): string | null {
  const t = token.toLowerCase();
  for (const a of areas) if (areaAliases(a).includes(t)) return a.slug;
  return null;
}

/**
 * Parse a subject line or spoken phrase into a command.
 * Returns null when no category could be identified.
 */
export function parseCommand(
  input: string,
  opts: { areas?: AreaOption[] } = {},
): ParsedCommand | null {
  const areas = opts.areas ?? [];
  const raw = (input ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return null;

  // Prompt code: "416292" optionally followed by a label for the entry.
  const codeMatch = raw.match(new RegExp(`(?:^|\\b)${PROMPT_CODE}\\b(.*)$`));
  if (codeMatch) {
    const label = (codeMatch[1] ?? "")
      .replace(/^[\s:—–-]+/, "")
      .trim();
    return {
      verb: "add",
      category: "prompt",
      areaSlug: null,
      docCategory: null,
      reimbursable: false,
      isPrivate: false,
      title: label,
      canonical: `add prompt`,
    };
  }

  const verbMatch = raw.match(/^([a-z]+)\b/i);
  const verbWord = verbMatch?.[1]?.toLowerCase() ?? "";
  const verb = VERBS[verbWord];
  if (!verb) return null;

  let rest = raw.slice(verbMatch![0].length).trim();
  // Everything after the first ":" / "-" separator that follows the target is title text.
  let explicitTitle = "";
  const sep = rest.search(/[:—]|\s[-–]\s/);
  if (sep >= 0) {
    explicitTitle = rest
      .slice(sep)
      .replace(/^[:—]\s*/, "")
      .replace(/^\s[-–]\s*/, "")
      .trim();
    rest = rest.slice(0, sep).trim();
  }

  const tokens = rest.split(/[\s\-_/]+/).filter(Boolean);
  let category: CommandCategory | null = null;
  let areaSlug: string | null = null;
  let docCategory: string | null = null;
  let reimbursable = false;
  let isPrivate = false;
  const leftover: string[] = [];

  for (const token of tokens) {
    const t = token.toLowerCase().replace(/[.,!?]+$/, "");
    if (!t) continue;
    const known = CATEGORY_WORDS[t];
    if (known && !category) {
      category = known.category;
      if (known.area && !areaSlug) areaSlug = resolveArea(known.area, areas) ?? known.area;
      continue;
    }
    if (REIMBURSE_WORDS.has(t)) {
      reimbursable = true;
      if (!category) category = "expense";
      continue;
    }
    if (PRIVATE_WORDS.has(t)) {
      isPrivate = true;
      continue;
    }
    if ((DOCUMENT_CATEGORIES as readonly string[]).includes(t)) {
      docCategory = t;
      if (!category) category = "document";
      continue;
    }
    const area = resolveArea(t, areas);
    if (area) {
      areaSlug = area;
      if (!category) category = "task";
      continue;
    }
    if (!FILLER.has(t)) leftover.push(token);
  }

  if (!category) return null;
  if (category === "task" && !areaSlug) areaSlug = "todo";
  if (category === "document" && !docCategory && !areaSlug) docCategory = "other";

  const title = (explicitTitle || leftover.join(" ")).trim();
  const suffix =
    category === "document"
      ? `document${docCategory ? `-${docCategory}` : areaSlug ? `-${areaSlug}` : ""}`
      : category === "task"
        ? areaSlug === "todo"
          ? "todo"
          : `${areaSlug}-task`
        : category === "expense" && reimbursable
          ? "expense-re"
          : category;

  return {
    verb,
    category,
    areaSlug,
    docCategory,
    reimbursable,
    isPrivate,
    title,
    canonical: `${verb} ${suffix}`,
  };
}

/** Human-readable list of the supported commands, for help replies and prompts. */
export function commandHelp(areas: AreaOption[] = []): string[] {
  const areaExamples = areas
    .filter((a) => a.slug !== "todo")
    .slice(0, 6)
    .map((a) => {
      const alias = areaAliases(a).find((x) => x.length <= 4) ?? a.slug;
      return `add ${alias}-task — new task in ${a.name}`;
    });
  return [
    "add todo — new to-do item",
    "find <words> — search every category and summarize the matches",
    "upd todo — update a to-do by title",
    "del todo — delete a to-do by title",
    "add priority — new priority",
    "add expense — new expense",
    "add expense-re — new reimbursable expense",
    "add appointment — new calendar appointment",
    "add grocery — new grocery item",
    "add contact — new saved contact",
    "add call — new call to place",
    "add vault — new private vault note",
    "add document-bill / document-vehicle — store attachments in that category",
    `${PROMPT_CODE} — body is appended to your assistant's Agent Studio instructions`,
    ...areaExamples,
  ];
}

// ---------------------------------------------------------------------------
// Field extraction
// ---------------------------------------------------------------------------

export type CommandFields = {
  values: Record<string, string>;
  /** Body text with the recognised "Key: value" lines removed. */
  freeText: string;
};

const FIELD_KEYS: Record<string, string> = {
  title: "title",
  name: "title",
  subject: "title",
  amount: "amount",
  total: "amount",
  cost: "amount",
  price: "amount",
  due: "due_date",
  "due date": "due_date",
  date: "due_date",
  when: "due_date",
  start: "due_date",
  time: "time",
  category: "category",
  area: "area",
  project: "project",
  notes: "notes",
  note: "notes",
  detail: "notes",
  details: "notes",
  description: "notes",
  location: "location",
  phone: "phone",
  number: "phone",
  email: "email",
  qty: "qty",
  quantity: "qty",
  unit: "unit",
  private: "private",
  recurrence: "recurrence",
  repeat: "recurrence",
  account: "payment_account_name",
  "payment account": "payment_account_name",
  last4: "payment_account_last4",
  "last 4": "payment_account_last4",
  from: "reimburse_from",
  "reimburse from": "reimburse_from",
  label: "label",
  role: "label",
  purpose: "purpose",
  body: "body",
};

export function extractFields(text: string): CommandFields {
  const values: Record<string, string> = {};
  const kept: string[] = [];
  for (const line of (text ?? "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z][A-Za-z0-9 ]{0,20}?)\s*[:=]\s*(.+?)\s*$/);
    const key = m?.[1] ? FIELD_KEYS[m[1].trim().toLowerCase()] : undefined;
    if (m && key && values[key] === undefined) {
      values[key] = m[2]!.trim();
      continue;
    }
    kept.push(line);
  }
  return { values, freeText: kept.join("\n").trim() };
}

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function iso(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate(),
  ).padStart(2, "0")}`;
}

/** Parse a loose date phrase to YYYY-MM-DD, or null. */
export function parseLooseDate(input: string | null | undefined, now = new Date()): string | null {
  const text = (input ?? "").toLowerCase().trim();
  if (!text) return null;
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const isoMatch = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]!.padStart(2, "0")}-${isoMatch[3]!.padStart(2, "0")}`;
  }
  const slash = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slash) {
    const year = slash[3]
      ? Number(slash[3].length === 2 ? `20${slash[3]}` : slash[3])
      : base.getUTCFullYear();
    return iso(new Date(Date.UTC(year, Number(slash[1]) - 1, Number(slash[2]))));
  }
  if (/\btoday\b/.test(text)) return iso(base);
  if (/\btomorrow\b/.test(text)) {
    base.setUTCDate(base.getUTCDate() + 1);
    return iso(base);
  }
  const inDays = text.match(/\bin (\d{1,3}) (day|days|week|weeks|month|months)\b/);
  if (inDays) {
    const n = Number(inDays[1]);
    const unit = inDays[2]!;
    if (unit.startsWith("day")) base.setUTCDate(base.getUTCDate() + n);
    else if (unit.startsWith("week")) base.setUTCDate(base.getUTCDate() + n * 7);
    else base.setUTCMonth(base.getUTCMonth() + n);
    return iso(base);
  }
  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m}[a-z]*\\b`).test(text));
  if (month >= 0) {
    const day = text.match(new RegExp(`${MONTHS[month]}[a-z]*\\.?\\s+(\\d{1,2})`));
    const year = text.match(/\b(20\d{2})\b/);
    if (day) {
      return iso(
        new Date(
          Date.UTC(year ? Number(year[1]) : base.getUTCFullYear(), month, Number(day[1])),
        ),
      );
    }
  }
  const weekday = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(text));
  if (weekday >= 0) {
    const delta = (weekday - base.getUTCDay() + 7) % 7 || 7;
    base.setUTCDate(base.getUTCDate() + delta);
    return iso(base);
  }
  return null;
}

/** Parse the first money-looking number out of text. */
export function parseAmount(input: string | null | undefined): number | null {
  const m = (input ?? "").match(/\$?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const n = Number(m[1]!.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Parse a "3:30pm" style time to HH:MM, or null. */
export function parseLooseTime(input: string | null | undefined): string | null {
  const m = (input ?? "").toLowerCase().match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  if (!m[3] && !m[2]) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Draft building
// ---------------------------------------------------------------------------

export type CommandDraft = {
  command: ParsedCommand;
  /** Column values ready for insert/update on the target table. */
  patch: Record<string, unknown>;
  /** Title-ish text used to find the item for upd/del. */
  target: string;
  /** Fields still required before the write can happen. */
  missing: string[];
};

export const TABLE_FOR: Record<CommandCategory, string> = {
  task: "tasks",
  priority: "priorities",
  expense: "expenses",
  appointment: "appointments",
  grocery: "grocery_items",
  contact: "contacts",
  call: "calls",
  vault: "vault_notes",
  document: "documents",
  prompt: "agent_settings",
};


/** The column that holds the human title for each category. */
export const TITLE_COLUMN: Record<CommandCategory, string> = {
  task: "title",
  priority: "title",
  expense: "name",
  appointment: "title",
  grocery: "name",
  contact: "name",
  call: "contact_name",
  vault: "title",
  document: "title",
  prompt: "prompt_extra",
};

export function buildDraft(
  command: ParsedCommand,
  body: string,
  now = new Date(),
): CommandDraft {
  const { values, freeText } = extractFields(body ?? "");
  const firstLine = freeText.split(/\r?\n/).find((l) => l.trim())?.trim() ?? "";
  const title = (values["title"] || command.title || firstLine).trim();
  const notes = values["notes"] ?? (title === firstLine ? freeText.split(/\r?\n/).slice(1).join("\n").trim() : freeText);
  const due = parseLooseDate(values["due_date"] ?? "", now) ?? parseLooseDate(freeText, now);
  const isPrivate =
    command.isPrivate || /^(y|yes|true|1)$/i.test((values["private"] ?? "").trim());
  const patch: Record<string, unknown> = {};
  const missing: string[] = [];

  switch (command.category) {
    case "task":
      patch["title"] = title;
      patch["area"] = command.areaSlug ?? "todo";
      if (values["project"]) patch["project"] = values["project"];
      if (due) patch["due_date"] = due;
      patch["is_private"] = isPrivate;
      break;
    case "priority":
      patch["title"] = title;
      if (notes) patch["note"] = notes;
      if (due) patch["due_date"] = due;
      patch["is_private"] = isPrivate;
      break;
    case "expense": {
      patch["name"] = title;
      const amount = parseAmount(values["amount"]) ?? parseAmount(freeText);
      if (amount !== null) patch["amount"] = amount;
      else missing.push("amount");
      if (values["category"]) patch["category"] = values["category"];
      if (due) patch["due_date"] = due;
      if (values["payment_account_name"]) patch["payment_account_name"] = values["payment_account_name"];
      if (values["payment_account_last4"]) {
        patch["payment_account_last4"] = values["payment_account_last4"].replace(/\D/g, "").slice(-4);
      }
      if (command.reimbursable) patch["reimbursable"] = true;
      if (values["reimburse_from"]) patch["reimburse_from"] = values["reimburse_from"];
      if (values["recurrence"]) patch["recurrence"] = values["recurrence"].toLowerCase();
      patch["is_private"] = isPrivate;
      break;
    }
    case "appointment": {
      patch["title"] = title;
      const day = due;
      const time = parseLooseTime(values["time"]) ?? parseLooseTime(freeText);
      if (day) {
        patch["starts_at"] = new Date(`${day}T${time ?? "09:00"}:00Z`).toISOString();
        patch["all_day"] = !time;
      } else missing.push("date");
      if (values["location"]) patch["location"] = values["location"];
      if (notes) patch["notes"] = notes;
      if (values["recurrence"]) patch["recurrence"] = values["recurrence"].toLowerCase();
      patch["is_private"] = isPrivate;
      break;
    }
    case "grocery": {
      patch["name"] = title;
      const qty = parseAmount(values["qty"]);
      if (qty !== null) patch["qty"] = qty;
      if (values["unit"]) patch["unit"] = values["unit"];
      if (values["category"]) patch["category"] = values["category"].toLowerCase();
      if (notes) patch["note"] = notes;
      patch["is_private"] = isPrivate;
      break;
    }
    case "contact": {
      patch["name"] = title;
      const phone = values["phone"] ?? freeText.match(/\+?\d[\d\-() .]{7,}\d/)?.[0] ?? "";
      if (phone) patch["phone"] = phone.trim();
      else missing.push("phone");
      if (values["label"]) patch["label"] = values["label"];
      if (notes) patch["notes"] = notes;
      patch["is_private"] = isPrivate;
      break;
    }
    case "call": {
      patch["contact_name"] = title;
      if (values["phone"]) patch["phone"] = values["phone"];
      if (values["purpose"] ?? notes) patch["purpose"] = values["purpose"] ?? notes;
      if (due) patch["scheduled_at"] = new Date(`${due}T${parseLooseTime(values["time"]) ?? "09:00"}:00Z`).toISOString();
      patch["is_private"] = isPrivate;
      break;
    }
    case "vault":
      patch["title"] = title || "Note";
      patch["body"] = values["body"] ?? freeText;
      break;
    case "document":
      patch["title"] = title;
      if (command.docCategory) patch["category"] = command.docCategory;
      if (command.areaSlug) patch["area_slug"] = command.areaSlug;
      if (notes) patch["description"] = notes;
      break;
    case "prompt": {
      // The whole body is the new instruction block; the subject remainder is
      // an optional label used in the appended header.
      const text = (body ?? "").trim();
      patch["label"] = command.title || "";
      patch["prompt_extra"] = text;
      if (!text) missing.push("instruction text in the email body");
      break;
    }
  }

  if (
    command.verb === "add" &&
    command.category !== "document" &&
    command.category !== "prompt" &&
    !title
  ) {
    missing.push("title");
  }
  if (command.verb !== "add" && command.category !== "prompt" && !title) missing.push("which item");

  return { command, patch, target: title, missing };
}

// ---------------------------------------------------------------------------
// Title matching for update/delete
// ---------------------------------------------------------------------------

export function scoreTitle(title: string, term: string): number {
  const t = (title ?? "").toLowerCase();
  const q = (term ?? "").toLowerCase().trim();
  if (!t || !q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 65;
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  if (!words.length) return 0;
  const hits = words.filter((w) => t.includes(w)).length;
  return Math.round((hits / words.length) * 50);
}

export function rankByTitle<T extends Record<string, any>>(
  rows: T[],
  term: string,
  titleKey = "title",
): (T & { _score: number })[] {
  return rows
    .map((r) => ({ ...r, _score: scoreTitle(String(r[titleKey] ?? ""), term) }))
    .filter((r) => r._score > 0)
    .sort((a, b) => b._score - a._score);
}

/** True when the top match is clearly ahead of the runner-up. */
export function titleHasClearWinner(scored: { _score: number }[]): boolean {
  if (!scored.length) return false;
  if (scored.length === 1) return scored[0]!._score >= 40;
  return scored[0]!._score >= 65 && scored[0]!._score - scored[1]!._score >= 15;
}
