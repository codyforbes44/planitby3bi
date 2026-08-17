/**
 * Server-side executor for parsed commands (email intake + voice tools).
 *
 * Takes a ParsedCommand/CommandDraft and performs the create/update/delete
 * against the user's own rows using the service-role client scoped by user_id.
 */
import {
  TABLE_FOR,
  TITLE_COLUMN,
  buildDraft,
  parseCommand,
  rankByTitle,
  titleHasClearWinner,
  type AreaOption,
  type CommandDraft,
  type ParsedCommand,
} from "@/lib/command-router";

export type Admin = any;

export class NeedsChoiceError extends Error {
  payload: { code: "needs_choice"; search: string; candidates: { id: string; title: string }[] };
  constructor(search: string, candidates: { id: string; title: string }[]) {
    super(
      `Several items match "${search}". Ask which one: ` +
        candidates.map((c, i) => `${i + 1}) ${c.title}`).join(", "),
    );
    this.payload = { code: "needs_choice", search, candidates };
  }
}

export class MissingFieldsError extends Error {
  payload: { code: "needs_fields"; missing: string[] };
  constructor(missing: string[]) {
    super(`Missing required detail: ${missing.join(", ")}`);
    this.payload = { code: "needs_fields", missing };
  }
}

/** The user's task areas, used for area shortcodes like "wf" / "mm". */
export async function loadAreas(s: Admin, userId: string): Promise<AreaOption[]> {
  const { data } = await s
    .from("task_areas")
    .select("slug,name")
    .eq("user_id", userId)
    .eq("archived", false)
    .order("position");
  const rows: AreaOption[] = (data ?? []).map((r: any) => ({ slug: r.slug, name: r.name }));
  if (!rows.some((r) => r.slug === "todo")) rows.push({ slug: "todo", name: "To-do" });
  return rows;
}

export async function parseForUser(
  s: Admin,
  userId: string,
  text: string,
): Promise<{ command: ParsedCommand | null; areas: AreaOption[] }> {
  const areas = await loadAreas(s, userId);
  return { command: parseCommand(text, { areas }), areas };
}

async function findTarget(
  s: Admin,
  userId: string,
  command: ParsedCommand,
  term: string,
): Promise<{ id: string; title: string }> {
  const table = TABLE_FOR[command.category];
  const titleCol = TITLE_COLUMN[command.category];
  let q = s.from(table).select(`id,${titleCol}`).eq("user_id", userId).limit(200);
  if (["tasks", "priorities", "appointments", "contacts", "vault_notes", "documents"].includes(table)) {
    q = q.is("deleted_at", null);
  }
  if (table === "tasks" && command.areaSlug) q = q.eq("area", command.areaSlug);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((r: any) => ({ id: String(r.id), title: String(r[titleCol] ?? "") }));
  const scored = rankByTitle(rows, term, "title");
  if (!scored.length) throw new Error(`No ${command.category} matches "${term}".`);
  if (!titleHasClearWinner(scored)) {
    throw new NeedsChoiceError(term, scored.slice(0, 5).map((r) => ({ id: r.id, title: r.title })));
  }
  return { id: scored[0]!.id, title: scored[0]!.title };
}

export type ExecResult = {
  ok: true;
  command: string;
  action: "created" | "updated" | "deleted";
  id: string;
  title: string;
  summary: string;
};

const LABEL: Record<string, string> = {
  task: "task",
  priority: "priority",
  expense: "expense",
  appointment: "appointment",
  grocery: "grocery item",
  contact: "contact",
  call: "call",
  vault: "vault note",
  document: "document",
  prompt: "assistant instruction",
};

const PROMPT_EXTRA_LIMIT = 20000;

/**
 * Append an emailed/spoken instruction block to the user's own Agent Studio
 * "Additional instructions" (agent_settings.prompt_extra). Never overwrites.
 */
async function appendPromptEntry(
  s: Admin,
  userId: string,
  label: string,
  text: string,
): Promise<ExecResult> {
  const body = text.trim();
  if (!body) throw new MissingFieldsError(["instruction text in the email body"]);
  const { data: row, error: readErr } = await s
    .from("agent_settings")
    .select("prompt_extra")
    .eq("user_id", userId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  const existing = String(row?.prompt_extra ?? "").trim();
  const stamp = new Date().toISOString().slice(0, 10);
  const header = `[Emailed ${stamp}${label ? ` — ${label}` : ""}]`;
  const block = `${header}\n${body}`;
  const next = existing ? `${existing}\n\n${block}` : block;
  if (next.length > PROMPT_EXTRA_LIMIT) {
    throw new Error(
      `That instruction is too long — your additional instructions would reach ${next.length} characters (limit ${PROMPT_EXTRA_LIMIT}). Trim it or clear older entries in Agent Studio.`,
    );
  }
  const { error } = await s
    .from("agent_settings")
    .upsert({ user_id: userId, prompt_extra: next }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  const title = label || `instruction ${stamp}`;
  return {
    ok: true,
    command: "add prompt",
    action: existing ? "updated" : "created",
    id: userId,
    title,
    summary: `Added ${body.length} characters to your assistant's instructions${label ? ` under "${label}"` : ""}. It is active now on voice, chat, Slack and email.`,
  };
}

/** Run a parsed command. Documents are handled by the caller (needs the file). */
export async function executeCommand(
  s: Admin,
  userId: string,
  draft: CommandDraft,
): Promise<ExecResult> {
  const { command, patch, target } = draft;
  if (command.category === "document") {
    throw new Error("Document commands require an attached file.");
  }
  if (command.category === "prompt") {
    return appendPromptEntry(
      s,
      userId,
      String(patch["label"] ?? ""),
      String(patch["prompt_extra"] ?? ""),
    );
  }
  if (draft.missing.length) throw new MissingFieldsError(draft.missing);

  const table = TABLE_FOR[command.category];
  const titleCol = TITLE_COLUMN[command.category];
  const label = LABEL[command.category] ?? command.category;

  if (command.verb === "add") {
    const insert: Record<string, unknown> = { ...patch, user_id: userId };
    if (table === "vault_notes") insert["body"] = String(patch["body"] ?? "");
    const { data, error } = await s.from(table).insert(insert).select(`id,${titleCol}`).single();
    if (error) throw new Error(error.message);
    const title = String((data as any)[titleCol] ?? target);
    return {
      ok: true,
      command: command.canonical,
      action: "created",
      id: String((data as any).id),
      title,
      summary: `Added ${label} "${title}"${command.category === "task" && command.areaSlug ? ` in ${command.areaSlug}` : ""}.`,
    };
  }

  const found = await findTarget(s, userId, command, target);

  if (command.verb === "del") {
    const soft = ["tasks", "priorities", "appointments", "contacts", "vault_notes", "documents"].includes(table);
    const { error } = soft
      ? await s.from(table).update({ deleted_at: new Date().toISOString() }).eq("id", found.id).eq("user_id", userId)
      : await s.from(table).delete().eq("id", found.id).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return {
      ok: true,
      command: command.canonical,
      action: "deleted",
      id: found.id,
      title: found.title,
      summary: `Deleted ${label} "${found.title}".`,
    };
  }

  // Update: never blank out the title with the search term.
  const update: Record<string, unknown> = { ...patch };
  delete update[titleCol];
  delete update["is_private"];
  if (!Object.keys(update).length) {
    throw new MissingFieldsError(["what to change (e.g. Due: Friday, Amount: 42.00, Notes: …)"]);
  }
  const { error } = await s.from(table).update(update).eq("id", found.id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return {
    ok: true,
    command: command.canonical,
    action: "updated",
    id: found.id,
    title: found.title,
    summary: `Updated ${label} "${found.title}" (${Object.keys(update).join(", ")}).`,
  };
}

export { buildDraft, parseCommand };
