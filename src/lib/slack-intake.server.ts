/**
 * Slack intake for Jessica.
 *
 * Reads new messages in the plan-it channel, maps the Slack author to a
 * registered plan.It user by email, runs the shared command vocabulary
 * (the same one email subjects and voice phrases use) and replies in thread
 * with the outcome. Every message is logged once so a pass is idempotent.
 */
import {
  DEFAULT_SLACK_CHANNEL,
  channelHistory,
  postMessage,
  resolveChannelId,
  userInfo,
  type SlackMessage,
} from "@/lib/slack.server";
import { buildDraft, commandHelp, type ParsedCommand } from "@/lib/command-router";
import {
  MissingFieldsError,
  NeedsChoiceError,
  executeCommand,
  loadAreas,
  parseCommand,
  type Admin,
} from "@/lib/command-exec.server";

export type SlackOutcome = {
  message_ts: string;
  channel: string;
  slack_user: string;
  sender: string;
  text: string;
  command: string | null;
  status: "done" | "skipped" | "error";
  detail: string;
};

const SIGNOFF = "\n\n_— Jessica, your plan.It assistant_";

/** Strip Slack mentions/links so the command parser sees plain text. */
function plainText(text: string): string {
  return text
    .replace(/<@[A-Z0-9]+(\|[^>]*)?>/g, " ")
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, "$2")
    .replace(/<(https?:[^>]+)>/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Map a Slack author to a plan.It account: the Slack profile email may differ
 * from the login email, so `profiles.slack_email` is checked first.
 */
async function userForEmail(s: Admin, email: string): Promise<string | null> {
  const bySlack = await s.from("profiles").select("user_id").ilike("slack_email", email).limit(1);
  if (bySlack.data?.[0]?.user_id) return bySlack.data[0].user_id;
  const byLogin = await s.from("profiles").select("user_id").ilike("email", email).limit(1);
  return byLogin.data?.[0]?.user_id ?? null;
}

/** Process one pass over a Slack channel. Safe to call repeatedly. */
export async function processSlackChannel(
  s: Admin,
  opts: { channel?: string; limit?: number } = {},
): Promise<{ processed: number; results: SlackOutcome[] }> {
  const channelName = (opts.channel ?? DEFAULT_SLACK_CHANNEL).replace(/^#/, "");
  const channelId = await resolveChannelId(channelName);

  const { data: last } = await s
    .from("slack_intake_log")
    .select("message_ts")
    .eq("channel", channelName)
    .order("message_ts", { ascending: false })
    .limit(1);
  const oldest = last?.[0]?.message_ts as string | undefined;

  const messages = (await channelHistory(channelId, { oldest, limit: opts.limit ?? 25 })).sort(
    (a, b) => Number(a.ts) - Number(b.ts),
  );

  const results: SlackOutcome[] = [];
  const emailCache = new Map<string, { email: string | null; name: string; isBot: boolean }>();

  for (const msg of messages as SlackMessage[]) {
    if (oldest && msg.ts === oldest) continue;
    if (msg.bot_id || !msg.user) continue; // never react to Jessica's own posts
    // Ignore Slack system chatter (joins, leaves, topic changes, pins…).
    if (msg.subtype && msg.subtype !== "huddle_thread" && msg.subtype !== "thread_broadcast") continue;
    const { data: seen } = await s
      .from("slack_intake_log")
      .select("id")
      .eq("channel", channelName)
      .eq("message_ts", msg.ts)
      .maybeSingle();
    if (seen) continue;

    const text = plainText(msg.text);
    let outcome: SlackOutcome = {
      message_ts: msg.ts,
      channel: channelName,
      slack_user: msg.user,
      sender: "",
      text: text.slice(0, 500),
      command: null,
      status: "error",
      detail: "",
    };
    let userId: string | null = null;

    try {
      if (!emailCache.has(msg.user)) {
        const info = await userInfo(msg.user);
        emailCache.set(msg.user, { email: info.email, name: info.name, isBot: info.is_bot });
      }
      const who = emailCache.get(msg.user)!;
      outcome.sender = who.email ?? who.name;
      if (who.isBot) continue;

      if (msg.subtype === "huddle_thread") {
        outcome = {
          ...outcome,
          status: "skipped",
          detail: "Huddle started — posted availability note.",
        };
        await postMessage({
          channel: channelId,
          threadTs: msg.thread_ts ?? msg.ts,
          text: `I'm in — say or type a command like \`add todo\`, \`add wf-task\` or \`upd expense\` and I'll handle it.${SIGNOFF}`,
        });
      } else if (!who.email) {
        outcome = { ...outcome, status: "skipped", detail: "Slack profile has no visible email." };
      } else {
        userId = await userForEmail(s, who.email);
        if (!userId) {
          outcome = {
            ...outcome,
            status: "skipped",
            detail: `${who.email} does not match a registered plan.It account.`,
          };
          await postMessage({
            channel: channelId,
            threadTs: msg.thread_ts ?? msg.ts,
            text: `I don't know who ${who.email} is yet. Add that address as your **Slack email** in plan.It → Settings → Your profile and I'll act on your commands here.${SIGNOFF}`,
          });
        } else {
          const areas = await loadAreas(s, userId);
          const command: ParsedCommand | null = parseCommand(text, { areas });
          if (!command) {
            // Not a command — stay quiet unless Jessica was addressed directly.
            const addressed = /jessica|<@/i.test(msg.text);
            outcome = { ...outcome, status: "skipped", detail: "Not a known command." };
            if (addressed) {
              await postMessage({
                channel: channelId,
                threadTs: msg.thread_ts ?? msg.ts,
                text: `I didn't recognise a command there. Try one of these:\n${commandHelp(areas)
                  .map((l) => `• ${l}`)
                  .join("\n")}${SIGNOFF}`,
              });
            }
          } else if (command.category === "document") {
            outcome = {
              ...outcome,
              command: command.canonical,
              status: "skipped",
              detail: "Document commands need an email attachment.",
            };
            await postMessage({
              channel: channelId,
              threadTs: msg.thread_ts ?? msg.ts,
              text: `Document filing needs the file attached — email it to planit.cron@gmail.com with the same subject (\`${command.canonical}\`) and I'll store it.${SIGNOFF}`,
            });
          } else {
            outcome.command = command.canonical;
            const draft = buildDraft(command, text);
            const result = await executeCommand(s, userId, draft);
            outcome = { ...outcome, status: "done", detail: result.summary };
            await postMessage({
              channel: channelId,
              threadTs: msg.thread_ts ?? msg.ts,
              text: `✅ ${result.summary}${SIGNOFF}`,
            });
          }
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      outcome = { ...outcome, status: "error", detail: message };
      const extra =
        e instanceof NeedsChoiceError
          ? `\n\nMatches:\n${e.payload.candidates
              .map((c, i) => `${i + 1}) ${c.title}`)
              .join("\n")}\n\nRepost with the exact title.`
          : e instanceof MissingFieldsError
            ? `\n\nAdd the missing detail on the same line, e.g. \`Amount: 84.20\` or \`Due: Friday\`.`
            : "";
      try {
        await postMessage({
          channel: channelId,
          threadTs: msg.thread_ts ?? msg.ts,
          text: `⚠️ I couldn't complete that: ${message}${extra}${SIGNOFF}`,
        });
      } catch (postErr) {
        console.error("slack reply failed", postErr);
      }
    }

    await s.from("slack_intake_log").insert({
      channel: outcome.channel,
      message_ts: outcome.message_ts,
      slack_user: outcome.slack_user,
      sender: outcome.sender,
      text: outcome.text,
      user_id: userId,
      command: outcome.command,
      status: outcome.status,
      detail: outcome.detail.slice(0, 2000),
    });
    results.push(outcome);
  }

  return { processed: results.length, results };
}
