/**
 * Slack intake for Jessica's custom Slack app.
 *
 * Handles one Slack `message` / `app_mention` event: maps the Slack user to a
 * registered account by profile email, parses the text with the shared command
 * vocabulary (identical to email subjects and voice phrases), performs the
 * write, stores any shared files as documents and replies in-thread.
 */
import { buildDraft, commandHelp, type ParsedCommand } from "@/lib/command-router";
import {
  MissingFieldsError,
  NeedsChoiceError,
  executeCommand,
  loadAreas,
  parseCommand,
  type Admin,
} from "@/lib/command-exec.server";
import {
  addReaction,
  downloadFile,
  memberChannelIds,
  planitChannelId,
  plainText,
  postMessage,
  userEmail,
} from "@/lib/slack.server";

const DOC_BUCKET = "documents";

/**
 * Detect the cross-category search command. Returns the search term,
 * "" when the verb was used with no term, or null when it isn't a search.
 */
function parseSearchCommand(text: string): string | null {
  const m = /^\s*(?:find|search(?:\s+for)?|look\s+up|lookup)\b[:\s]*(.*)$/i.exec(text.trim());
  if (!m) return null;
  return (m[1] ?? "")
    .replace(/^(?:for|all|everything|any)\s+/i, "")
    .replace(/[?!.]+$/, "")
    .trim();
}
/** Sign-off for the acting user's own assistant identity (never a shared one). */
async function signOffFor(userId: string | null): Promise<string> {
  try {
    const { resolveSignOff } = await import("@/lib/agent-identity.server");
    return `\n\n_${await resolveSignOff(userId)}_`;
  } catch {
    return "";
  }
}
/** How many prior turns of a Slack thread Jessica gets as memory. */
const THREAD_MEMORY = 20;

export type SlackEvent = {
  type?: string;
  subtype?: string;
  bot_id?: string;
  user?: string;
  text?: string;
  channel?: string;
  channel_type?: string;
  ts?: string;
  thread_ts?: string;
  files?: any[];
};

export type SlackOutcome = {
  event_id: string;
  channel: string;
  channel_type: string;
  slack_user: string;
  sender: string;
  text: string;
  command: string | null;
  status: "done" | "skipped" | "error" | "ignored";
  detail: string;
};

/**
 * Map a Slack sender to a plan.It account:
 * explicit link by Slack user id → explicit link by Slack email →
 * Slack profile email matching a profile email.
 */
async function resolveSender(
  s: Admin,
  slackUserId: string,
  email: string | null,
): Promise<string | null> {
  const { data: byId } = await s
    .from("slack_user_links")
    .select("user_id")
    .eq("slack_user_id", slackUserId)
    .maybeSingle();
  if (byId?.user_id) return String(byId.user_id);
  if (email) {
    const { data: byEmail } = await s
      .from("slack_user_links")
      .select("user_id")
      .ilike("slack_email", email)
      .limit(1);
    if (byEmail?.[0]?.user_id) return String(byEmail[0].user_id);
    const { data } = await s.from("profiles").select("user_id,email").ilike("email", email).limit(1);
    if (data?.[0]?.user_id) return String(data[0].user_id);
  }
  return null;
}

async function storeSlackFile(
  s: Admin,
  userId: string,
  file: any,
  meta: { title: string; category: string; areaSlug: string | null; description: string | null },
): Promise<{ id: string; title: string }> {
  const url = String(file?.url_private_download ?? file?.url_private ?? "");
  if (!url) throw new Error("That file has no downloadable URL.");
  const bytes = await downloadFile(url);
  const name = String(file?.name ?? "slack-upload");
  const mime = String(file?.mimetype ?? "application/octet-stream");
  const safe = name.replace(/[^A-Za-z0-9._-]+/g, "-");
  const path = `${userId}/${crypto.randomUUID()}-${safe}`;
  const { error: upErr } = await s.storage
    .from(DOC_BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: false });
  if (upErr) throw new Error(upErr.message);
  const { data: row, error } = await s
    .from("documents")
    .insert({
      user_id: userId,
      title: meta.title || name,
      description: meta.description,
      category: meta.category,
      area_slug: meta.areaSlug,
      storage_path: path,
      file_name: name,
      file_size: bytes.byteLength,
      mime_type: mime,
    })
    .select("id,title")
    .single();
  if (error) throw new Error(error.message);
  void summarizeStored(s, userId, String(row.id)).catch((e) =>
    console.error("slack summarize failed", e),
  );
  return { id: String(row.id), title: String(row.title) };
}

/** Same digest flow as email intake / the Documents page upload. */
async function summarizeStored(s: Admin, userId: string, documentId: string): Promise<void> {
  const { data: row } = await s
    .from("documents")
    .select("id,title,file_name,mime_type,storage_path,summary_version")
    .eq("id", documentId)
    .maybeSingle();
  if (!row) return;
  const { isSummarizableMime, generateDocumentSummary, summaryToText, SUMMARY_MODEL } =
    await import("@/lib/document-summary.server");
  if (!isSummarizableMime(row.mime_type)) return;
  const { data: blob, error } = await s.storage.from(DOC_BUCKET).download(row.storage_path);
  if (error || !blob) return;
  const summary = await generateDocumentSummary({
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mime: row.mime_type ?? "application/octet-stream",
    fileName: row.file_name,
    title: row.title,
  });
  const text = summaryToText(summary);
  const version = (row.summary_version ?? 0) + 1;
  const json = JSON.parse(JSON.stringify(summary));
  await s
    .from("documents")
    .update({
      summary: text,
      summary_json: json,
      summary_model: SUMMARY_MODEL,
      summary_error: null,
      summary_version: version,
      summarized_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  await s.from("document_summary_versions").insert({
    user_id: userId,
    document_id: row.id,
    version,
    summary: text,
    summary_json: json,
    summary_model: SUMMARY_MODEL,
  });
}

const ENTITY_FOR: Record<string, string> = {
  task: "tasks",
  expense: "expenses",
  priority: "priorities",
  appointment: "appointments",
  call: "calls",
  contact: "contacts",
  grocery: "grocery_items",
};

/**
 * Answer a free-form Slack message with the shared assistant brain: same
 * system prompt and same tool catalog the voice agent runs on, so Jessica
 * knows the user's whole platform state and can hold a real conversation.
 * Thread turns are persisted so follow-ups keep context.
 */
async function converse(
  s: Admin,
  userId: string,
  channel: string,
  threadTs: string,
  message: string,
): Promise<{ text: string; tools: string[] }> {
  const { askAssistant } = await import("@/lib/assistant-brain.server");
  const { data: prior } = await s
    .from("slack_thread_turns")
    .select("role,content,created_at")
    .eq("channel", channel)
    .eq("thread_ts", threadTs)
    .order("created_at", { ascending: true })
    .limit(THREAD_MEMORY);
  const history = (prior ?? []).map((t: any) => ({
    role: t.role === "assistant" ? ("assistant" as const) : ("user" as const),
    content: String(t.content),
  }));
  const result = await askAssistant({
    userId,
    message,
    history,
    channel: "slack",
    conversationId: `slack:${channel}:${threadTs}`,
  });
  const { error: memErr } = await s.from("slack_thread_turns").insert([
    {
      user_id: userId,
      channel,
      thread_ts: threadTs,
      role: "user",
      content: message.slice(0, 4000),
      tools: [],
    },
    {
      user_id: userId,
      channel,
      thread_ts: threadTs,
      role: "assistant",
      content: result.text.slice(0, 4000),
      tools: result.tools,
    },
  ]);
  if (memErr) console.error("slack thread memory insert failed", memErr.message);
  return { text: result.text, tools: result.tools };
}

async function sayAs(
  userId: string | null,
  channel: string,
  thread: string | undefined,
  text: string,
): Promise<void> {
  try {
    const signoff = await signOffFor(userId);
    await postMessage({ channel, text: `${text}${signoff}`, thread_ts: thread ?? null });
  } catch (e) {
    console.error("slack reply failed", e instanceof Error ? e.message : e);
  }
}

/**
 * True when this event should be treated as a command source: any DM, any
 * mention, #plan-it, or any channel Jessica has been invited to.
 */
export async function inScope(event: SlackEvent): Promise<boolean> {
  if (event.channel_type === "im") return true;
  if (event.type === "app_mention") return true;
  const planit = await planitChannelId().catch(() => null);
  if (planit && event.channel === planit) return true;
  const members = await memberChannelIds().catch(() => [] as string[]);
  return !!event.channel && members.includes(event.channel);
}

/**
 * Handle a single Slack event end to end. Records the outcome in
 * slack_intake_log; the unique event id keeps Slack retries idempotent.
 */
export async function handleSlackEvent(
  s: Admin,
  event: SlackEvent,
  eventId: string,
): Promise<SlackOutcome | null> {
  const ignore = async (reason: string): Promise<null> => {
    await s
      .from("slack_intake_log")
      .insert({
        event_id: eventId,
        channel: String(event.channel ?? ""),
        channel_type: String(event.channel_type ?? ""),
        message_ts: event.ts ?? "",
        slack_user: String(event.user ?? ""),
        sender: "",
        user_id: null,
        text: String(event.text ?? "").slice(0, 2000),
        command: null,
        status: "ignored",
        detail: reason,
      })
      .then(() => undefined, () => undefined);
    return null;
  };

  // Ignore bots, edits, joins and our own messages so Jessica never loops.
  if (event.bot_id || (event.subtype && event.subtype !== "file_share"))
    return ignore(`Ignored ${event.bot_id ? "bot message" : `subtype ${event.subtype}`}.`);
  if (!event.user) return ignore("Event had no sender.");
  if (event.type !== "message" && event.type !== "app_mention")
    return ignore(`Ignored event type ${event.type ?? "unknown"}.`);
  if (!(await inScope(event)))
    return ignore(`Channel ${event.channel ?? "?"} is not in scope — invite Jessica to it.`);

  const { data: seen } = await s
    .from("slack_intake_log")
    .select("id")
    .eq("event_id", eventId)
    .maybeSingle();
  if (seen) return null; // Slack retry of an event already handled

  const channel = String(event.channel ?? "");
  const thread = event.thread_ts ?? event.ts;
  const text = plainText(event.text ?? "");
  const mentioned = /<@[A-Z0-9]+>/.test(String(event.text ?? "")) || event.type === "app_mention";
  const isDm = event.channel_type === "im";

  let outcome: SlackOutcome = {
    event_id: eventId,
    channel,
    channel_type: String(event.channel_type ?? (event.type === "app_mention" ? "channel" : "")),
    slack_user: String(event.user),
    sender: "",
    text: text.slice(0, 2000),
    command: null,
    status: "error",
    detail: "",
  };
  let userId: string | null = null;
  // Replies always sign off with the acting user's own assistant identity.
  const say = (channel: string, thread: string | undefined, text: string) =>
    sayAs(userId, channel, thread, text);

  try {
    const email = await userEmail(String(event.user));
    outcome.sender = email ?? "";
    userId = await resolveSender(s, String(event.user), email);
    if (!userId) {
      // Always answer a DM or a mention, even when we can't act.
      if (isDm || mentioned) {
        await say(
          channel,
          thread,
          `I can't act on that yet — ${email ?? "your Slack account"} isn't linked to a plan.It account. Ask an admin to link this Slack user in the app (side panel → Slack tab) and I'll pick up right where you left off.`,
        );
      }
      outcome = { ...outcome, status: "skipped", detail: `Unknown sender ${email ?? event.user}.` };
    } else {
      const areas = await loadAreas(s, userId);
      // "find <words>" / "search <words>": one sweep across every category.
      const searchTerm = parseSearchCommand(text);
      const command: ParsedCommand | null =
        searchTerm === null ? parseCommand(text, { areas }) : null;
      if (searchTerm !== null) {
        if (!searchTerm) {
          await say(channel, thread, "What should I search for? Try `find water bill`.");
          outcome = { ...outcome, command: "find", status: "skipped", detail: "Empty search term." };
        } else {
          const { searchEverything, formatSearchReply } = await import(
            "@/lib/global-search.server"
          );
          const result = await searchEverything(s, userId, searchTerm);
          await say(channel, thread, formatSearchReply(result));
          outcome = {
            ...outcome,
            command: "find",
            status: "done",
            detail: `Searched all categories for “${searchTerm}” — ${result.total} match(es).`,
          };
        }
      } else if (!command) {
        if (isDm || mentioned) {
          // No shorthand command — talk it through with the shared brain, which
          // sees the same platform snapshot and tools as voice.
          try {
            const answer = await converse(s, userId, channel, thread ?? String(event.ts), text);
            await say(channel, thread, answer.text);
            outcome = {
              ...outcome,
              command: "chat",
              status: "done",
              detail: answer.tools.length
                ? `Answered conversationally (used ${answer.tools.join(", ")}).`
                : "Answered conversationally.",
            };
          } catch (e) {
            console.error("slack brain failed", e instanceof Error ? e.message : e);
            await say(
              channel,
              thread,
              `I couldn't think that one through just now. You can also use a shorthand command:\n${commandHelp(
                areas,
              )
                .map((l) => `• ${l}`)
                .join("\n")}`,
            );
            outcome = {
              ...outcome,
              command: "chat",
              status: "error",
              detail: `Conversation failed: ${e instanceof Error ? e.message : String(e)}`,
            };
          }
        } else {
          // Plain channel chatter — stay quiet, but record that it arrived.
          return ignore("Channel chatter with no command and no mention.");
        }
      } else {
        outcome.command = command.canonical;
        const draft = buildDraft(command, text);
        const files: any[] = Array.isArray(event.files) ? event.files : [];

        if (command.category === "document") {
          if (!files.length) throw new Error("Attach the file to the message and send it again.");
          const stored: string[] = [];
          for (const f of files) {
            const doc = await storeSlackFile(s, userId, f, {
              title: draft.target || String(f?.name ?? "").replace(/\.[^.]+$/, ""),
              category: command.docCategory ?? "other",
              areaSlug: command.areaSlug,
              description: (draft.patch["description"] as string) ?? null,
            });
            stored.push(doc.title);
          }
          outcome = {
            ...outcome,
            status: "done",
            detail: `Stored ${stored.length} document${stored.length === 1 ? "" : "s"}: ${stored.join(", ")}`,
          };
          await say(channel, thread, outcome.detail);
          if (event.ts) await addReaction(channel, event.ts, "white_check_mark");
        } else {
          const result = await executeCommand(s, userId, draft);
          const extras: string[] = [];
          if (files.length && result.action !== "deleted") {
            for (const f of files) {
              const doc = await storeSlackFile(s, userId, f, {
                title: String(f?.name ?? "attachment").replace(/\.[^.]+$/, ""),
                category: command.category === "expense" ? "receipt" : "other",
                areaSlug: command.category === "task" ? command.areaSlug : null,
                description: null,
              });
              await s.from("document_links").insert({
                user_id: userId,
                document_id: doc.id,
                entity_type: ENTITY_FOR[command.category] ?? "grocery_items",
                entity_id: result.id,
              });
              extras.push(doc.title);
            }
          }
          outcome = {
            ...outcome,
            status: "done",
            detail: result.summary + (extras.length ? ` Attached: ${extras.join(", ")}.` : ""),
          };
          await say(channel, thread, outcome.detail);
          if (event.ts) await addReaction(channel, event.ts, "white_check_mark");
        }
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    outcome = { ...outcome, status: "error", detail: message };
    const extra =
      e instanceof NeedsChoiceError
        ? `\n\nMatches:\n${e.payload.candidates
            .map((c, i) => `${i + 1}. ${c.title}`)
            .join("\n")}\n\nReply with the number or the exact title.`
        : e instanceof MissingFieldsError
          ? `\n\nAdd the missing detail on its own line, e.g. \`Amount: 84.20\` or \`Due: Friday\`.`
          : "";
    await say(channel, thread, `I couldn't complete that: ${message}${extra}`);
  }

  await s.from("slack_intake_log").insert({
    event_id: outcome.event_id,
    channel: outcome.channel,
    channel_type: outcome.channel_type,
    message_ts: event.ts ?? "",
    slack_user: outcome.slack_user,
    sender: outcome.sender,
    user_id: userId,
    text: outcome.text,
    command: outcome.command,
    status: outcome.status,
    detail: outcome.detail.slice(0, 2000),
  });

  return outcome;
}
