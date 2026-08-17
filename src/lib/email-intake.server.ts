/**
 * Email intake for the agent inbox (planit.cron@gmail.com).
 *
 * Reads unprocessed mail, maps the sender to a registered user by profile
 * email, parses the subject with the shared command vocabulary, performs the
 * write (including storing attachments as documents), replies with the result
 * and archives the thread so it is never handled twice.
 */
import { buildRawEmail, gmailFetch, type GmailAccount } from "@/lib/gmail.server";
import { buildDraft, commandHelp, type ParsedCommand } from "@/lib/command-router";
import {
  MissingFieldsError,
  NeedsChoiceError,
  executeCommand,
  loadAreas,
  parseCommand,
  type Admin,
} from "@/lib/command-exec.server";

const ACCOUNT: GmailAccount = "cron";
const PROCESSED_LABEL = "planit/processed";
const DOC_BUCKET = "documents";

export type IntakeOutcome = {
  message_id: string;
  sender: string;
  subject: string;
  command: string | null;
  status: "done" | "skipped" | "error";
  detail: string;
};

type Attachment = { filename: string; mimeType: string; attachmentId: string; size: number };

function headerMap(payload: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const h of payload?.headers ?? []) {
    if (h?.name) out[String(h.name).toLowerCase()] = String(h.value ?? "");
  }
  return out;
}

function decodeBase64Url(data: string): Uint8Array {
  const bin = atob(String(data).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function textOf(payload: any): string {
  const parts: { mime: string; data: string }[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (n.body?.data) parts.push({ mime: String(n.mimeType ?? ""), data: n.body.data });
    for (const c of n.parts ?? []) walk(c);
  };
  walk(payload);
  const pick = parts.find((p) => p.mime === "text/plain") ?? parts[0];
  if (!pick) return "";
  const raw = new TextDecoder("utf-8").decode(decodeBase64Url(pick.data));
  if (pick.mime === "text/html") {
    return raw
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  // Drop quoted replies/signatures so only the new content is parsed.
  return raw.split(/\n(?:>|On .+wrote:|--\s*$)/)[0]!.trim();
}

function attachmentsOf(payload: any): Attachment[] {
  const out: Attachment[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (n.filename && n.body?.attachmentId) {
      out.push({
        filename: String(n.filename),
        mimeType: String(n.mimeType ?? "application/octet-stream"),
        attachmentId: String(n.body.attachmentId),
        size: Number(n.body.size ?? 0),
      });
    }
    for (const c of n.parts ?? []) walk(c);
  };
  walk(payload);
  return out;
}

function senderEmail(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m?.[1] ?? from).trim().toLowerCase();
}

async function ensureLabelId(): Promise<string | null> {
  try {
    const list = await gmailFetch("/users/me/labels", { account: ACCOUNT });
    const found = (list?.labels ?? []).find(
      (l: any) => String(l.name).toLowerCase() === PROCESSED_LABEL,
    );
    if (found?.id) return String(found.id);
    const created = await gmailFetch("/users/me/labels", {
      method: "POST",
      account: ACCOUNT,
      body: { name: PROCESSED_LABEL, labelListVisibility: "labelShow", messageListVisibility: "show" },
    });
    return created?.id ? String(created.id) : null;
  } catch (e) {
    console.error("could not resolve processed label", e);
    return null;
  }
}

async function userForSender(s: Admin, email: string): Promise<string | null> {
  const { data } = await s.from("profiles").select("user_id,email").ilike("email", email).limit(1);
  return data?.[0]?.user_id ?? null;
}

async function storeAttachment(
  s: Admin,
  userId: string,
  messageId: string,
  att: Attachment,
  meta: { title: string; category: string; areaSlug: string | null; description: string | null },
): Promise<{ id: string; title: string }> {
  const part = await gmailFetch(
    `/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(att.attachmentId)}`,
    { account: ACCOUNT },
  );
  const bytes = decodeBase64Url(String(part?.data ?? ""));
  const safe = att.filename.replace(/[^A-Za-z0-9._-]+/g, "-");
  const path = `${userId}/${crypto.randomUUID()}-${safe}`;
  const { error: upErr } = await s.storage.from(DOC_BUCKET).upload(path, bytes, {
    contentType: att.mimeType,
    upsert: false,
  });
  if (upErr) throw new Error(upErr.message);
  const { data: row, error } = await s
    .from("documents")
    .insert({
      user_id: userId,
      title: meta.title || att.filename,
      description: meta.description,
      category: meta.category,
      area_slug: meta.areaSlug,
      storage_path: path,
      file_name: att.filename,
      file_size: bytes.byteLength,
      mime_type: att.mimeType,
    })
    .select("id,title")
    .single();
  if (error) throw new Error(error.message);
  void summarizeStored(s, userId, row.id).catch((e) => console.error("intake summarize failed", e));
  return { id: String(row.id), title: String(row.title) };
}

/** Best-effort digest generation, mirroring the Documents page upload flow. */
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

async function reply(msg: any, subject: string, body: string): Promise<void> {
  const h = headerMap(msg?.payload);
  const to = h["from"];
  if (!to) return;
  const messageId = h["message-id"] ?? null;
  const raw = buildRawEmail({
    to,
    subject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
    body,
    inReplyTo: messageId,
    references: messageId,
  });
  await gmailFetch("/users/me/messages/send", {
    method: "POST",
    account: ACCOUNT,
    body: { raw, ...(msg?.threadId ? { threadId: msg.threadId } : {}) },
  });
}

async function finish(msg: any, labelId: string | null): Promise<void> {
  await gmailFetch(`/users/me/messages/${encodeURIComponent(msg.id)}/modify`, {
    method: "POST",
    account: ACCOUNT,
    body: {
      addLabelIds: labelId ? [labelId] : [],
      removeLabelIds: ["INBOX", "UNREAD"],
    },
  });
}

/**
 * Sign-off for the sender's own assistant identity. Each account gets its own
 * persona name — nothing is shared between users.
 */
async function signOffFor(userId: string | null): Promise<string> {
  try {
    const { resolveSignOff } = await import("@/lib/agent-identity.server");
    return `\n\n— ${(await resolveSignOff(userId)).replace(/^—\s*/, "")}`;
  } catch {
    return "";
  }
}

/**
 * Re-publish the user's own agent so an emailed instruction takes effect on
 * voice/chat immediately instead of waiting for the hourly sync.
 */
async function syncAgentFor(userId: string): Promise<void> {
  try {
    const token = process.env["AGENT_SYNC_ADMIN_TOKEN"];
    if (!token) return;
    const { publicBaseUrl } = await import("@/lib/agent-config");
    await fetch(`${publicBaseUrl()}/api/public/agent-sync?user=${encodeURIComponent(userId)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    console.error("scoped agent sync failed", e);
  }
}

/** Process the agent inbox once. Safe to call repeatedly. */
export async function processInbox(
  s: Admin,
  opts: { limit?: number } = {},
): Promise<{ processed: number; results: IntakeOutcome[] }> {
  const labelId = await ensureLabelId();
  const list = await gmailFetch(
    `/users/me/messages?maxResults=${opts.limit ?? 15}&q=${encodeURIComponent(
      `in:inbox -label:${PROCESSED_LABEL}`,
    )}`,
    { account: ACCOUNT },
  );
  const ids: string[] = (list?.messages ?? []).map((m: any) => String(m.id));
  const results: IntakeOutcome[] = [];

  for (const id of ids) {
    const { data: seen } = await s
      .from("email_intake_log")
      .select("id")
      .eq("message_id", id)
      .maybeSingle();
    if (seen) continue;
    let outcome: IntakeOutcome = {
      message_id: id,
      sender: "",
      subject: "",
      command: null,
      status: "error",
      detail: "",
    };
    let msg: any = null;
    let userId: string | null = null;
    try {
      msg = await gmailFetch(`/users/me/messages/${encodeURIComponent(id)}?format=full`, {
        account: ACCOUNT,
      });
      const h = headerMap(msg?.payload);
      const sender = senderEmail(h["from"] ?? "");
      const subject = h["subject"] ?? "";
      outcome = { ...outcome, sender, subject };

      userId = await userForSender(s, sender);
      if (!userId) {
        outcome = {
          ...outcome,
          status: "skipped",
          detail: `Sender ${sender} does not match a registered account.`,
        };
        await finish(msg, labelId);
      } else {
        const areas = await loadAreas(s, userId);
        const command: ParsedCommand | null = parseCommand(subject, { areas });
        if (!command) {
          // Not a shorthand command: answer conversationally with the user's
          // own agent configuration (personality, knowledge, emailed prompt
          // instructions) so email behaves like voice/chat/Slack.
          const question = [subject, textOf(msg?.payload)].filter((t) => t && t.trim()).join("\n\n").trim();
          let answer = "";
          if (question) {
            try {
              const { askAssistant } = await import("@/lib/assistant-brain.server");
              const res = await askAssistant({
                userId,
                message: question,
                channel: "slack",
                context:
                  "This message arrived by email. Reply as a short, well-structured email body (no subject line, no markdown tables). Honour the user's additional instructions.",
              });
              answer = res.text.trim();
            } catch (e) {
              console.error("intake brain reply failed", e);
            }
          }
          if (answer) {
            outcome = { ...outcome, status: "done", detail: `Answered by assistant: ${answer.slice(0, 200)}` };
            await reply(msg, subject, `${answer}${await signOffFor(userId)}`);
          } else {
            outcome = { ...outcome, status: "skipped", detail: "Subject is not a known command." };
            await reply(
              msg,
              subject,
              `I couldn't recognise that subject line. Try one of these:\n\n${commandHelp(areas)
                .map((l) => `• ${l}`)
                .join("\n")}${await signOffFor(userId)}`,
            );
          }
          await finish(msg, labelId);
        } else {
          outcome.command = command.canonical;
          const body = textOf(msg?.payload);
          const draft = buildDraft(command, body);
          const attachments = attachmentsOf(msg?.payload);

          if (command.category === "document") {
            if (!attachments.length) throw new Error("No attachment found to store.");
            const stored: string[] = [];
            for (const att of attachments) {
              const doc = await storeAttachment(s, userId, id, att, {
                title: draft.target || att.filename.replace(/\.[^.]+$/, ""),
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
            await reply(msg, subject, `${outcome.detail}${await signOffFor(userId)}`);
            await finish(msg, labelId);
          } else if (command.category === "prompt") {
            const result = await executeCommand(s, userId, draft);
            await syncAgentFor(userId);
            outcome = { ...outcome, status: "done", detail: result.summary };
            await reply(msg, subject, `${result.summary}${await signOffFor(userId)}`);
            await finish(msg, labelId);
          } else {
            const result = await executeCommand(s, userId, draft);
            // Any attachments ride along: stored, then linked to the new item.
            const extras: string[] = [];
            if (attachments.length && result.action !== "deleted") {
              for (const att of attachments) {
                const doc = await storeAttachment(s, userId, id, att, {
                  title: att.filename.replace(/\.[^.]+$/, ""),
                  category: command.category === "expense" ? "receipt" : "other",
                  areaSlug: command.category === "task" ? command.areaSlug : null,
                  description: null,
                });
                await s.from("document_links").insert({
                  user_id: userId,
                  document_id: doc.id,
                  entity_type:
                    command.category === "task"
                      ? "tasks"
                      : command.category === "expense"
                        ? "expenses"
                        : command.category === "priority"
                          ? "priorities"
                          : command.category === "appointment"
                            ? "appointments"
                            : command.category === "call"
                              ? "calls"
                              : command.category === "contact"
                                ? "contacts"
                                : "grocery_items",
                  entity_id: result.id,
                });
                extras.push(doc.title);
              }
            }
            outcome = {
              ...outcome,
              status: "done",
              detail:
                result.summary +
                (extras.length ? ` Attached: ${extras.join(", ")}.` : ""),
            };
            await reply(msg, subject, `${outcome.detail}${await signOffFor(userId)}`);
            await finish(msg, labelId);
          }
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      outcome = { ...outcome, status: "error", detail: message };
      if (msg) {
        const extra =
          e instanceof NeedsChoiceError
            ? `\n\nMatches:\n${e.payload.candidates.map((c, i) => `${i + 1}) ${c.title}`).join("\n")}\n\nResend with the exact title in the subject or body.`
            : e instanceof MissingFieldsError
              ? `\n\nAdd the missing detail as a line in the body, e.g. "Amount: 84.20" or "Due: Friday".`
              : "";
        try {
          await reply(msg, outcome.subject, `I couldn't complete that: ${message}${extra}${await signOffFor(userId)}`);
          await finish(msg, labelId);
        } catch (replyErr) {
          console.error("intake reply failed", replyErr);
        }
      }
    }

    await s.from("email_intake_log").insert({
      message_id: outcome.message_id,
      sender: outcome.sender,
      user_id: userId,
      subject: outcome.subject,
      command: outcome.command,
      status: outcome.status,
      detail: outcome.detail.slice(0, 2000),
    });
    results.push(outcome);
  }

  return { processed: results.length, results };
}
