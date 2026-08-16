/**
 * Slack Web API helpers for Jessica's custom Slack app.
 *
 * Uses the bot token from the custom app (SLACK_BOT_TOKEN) directly against
 * slack.com — the managed connector cannot receive events, so the custom app
 * owns both directions.
 */
const SLACK_API = "https://slack.com/api";

export function slackBotToken(): string {
  const token = process.env["SLACK_BOT_TOKEN"];
  if (!token) throw new Error("SLACK_BOT_TOKEN is not configured");
  return token;
}

export function slackSigningSecret(): string | null {
  return process.env["SLACK_SIGNING_SECRET"] ?? null;
}

/** Channel Jessica listens to. Resolved by name when the id is not configured. */
export const PLANIT_CHANNEL_NAME = "plan-it";

export async function slackFetch(
  method: string,
  init: { body?: Record<string, unknown>; query?: Record<string, string | number | undefined> } = {},
): Promise<any> {
  const token = slackBotToken();
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(init.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }
  const url = `${SLACK_API}/${method}${qs.size ? `?${qs.toString()}` : ""}`;
  const res = await fetch(url, {
    method: init.body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json; charset=utf-8" } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const raw = await res.text();
  if (!res.ok) {
    console.error(`slack ${method} failed [${res.status}]: ${raw.slice(0, 500)}`);
    throw new Error(`Slack ${method} failed [${res.status}]: ${raw.slice(0, 300)}`);
  }
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`Slack ${method} returned non-JSON: ${raw.slice(0, 200)}`);
  }
  if (!data.ok) throw new Error(`Slack ${method} error: ${data.error ?? "unknown"}`);
  return data;
}

export async function postMessage(input: {
  channel: string;
  text: string;
  thread_ts?: string | null;
}): Promise<{ ts: string; channel: string }> {
  const data = await slackFetch("chat.postMessage", {
    body: {
      channel: input.channel,
      text: input.text,
      ...(input.thread_ts ? { thread_ts: input.thread_ts } : {}),
    },
  });
  return { ts: String(data.ts), channel: String(data.channel) };
}

export async function addReaction(channel: string, ts: string, name: string): Promise<void> {
  try {
    await slackFetch("reactions.add", { body: { channel, timestamp: ts, name } });
  } catch (e) {
    // already_reacted / missing scope should never break intake
    console.error("slack reaction failed", e instanceof Error ? e.message : e);
  }
}

export async function userEmail(slackUserId: string): Promise<string | null> {
  try {
    const data = await slackFetch("users.info", { query: { user: slackUserId } });
    const email = data?.user?.profile?.email;
    return email ? String(email).trim().toLowerCase() : null;
  } catch (e) {
    console.error("slack users.info failed", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function lookupByEmail(email: string): Promise<string | null> {
  try {
    const data = await slackFetch("users.lookupByEmail", { query: { email } });
    return data?.user?.id ? String(data.user.id) : null;
  } catch {
    return null;
  }
}

export type SlackChannel = { id: string; name: string; is_member: boolean; is_private: boolean };

/** Every channel visible to the bot, with membership flags. */
export async function listChannels(): Promise<SlackChannel[]> {
  const out: SlackChannel[] = [];
  let cursor = "";
  do {
    const page = await slackFetch("conversations.list", {
      query: { limit: 200, types: "public_channel,private_channel", cursor: cursor || undefined },
    });
    for (const c of page.channels ?? []) {
      out.push({
        id: String(c.id),
        name: String(c.name ?? ""),
        is_member: !!c.is_member,
        is_private: !!c.is_private,
      });
    }
    cursor = page.response_metadata?.next_cursor ?? "";
  } while (cursor);
  return out;
}

/**
 * Resolve the #plan-it channel id: env override, else the channel named
 * `plan-it`, else any channel Jessica has been invited to.
 */
export async function planitChannelId(): Promise<string | null> {
  const configured = process.env["SLACK_PLANIT_CHANNEL_ID"];
  if (configured) return configured;
  const channels = await listChannels();
  const named = channels.find((c) => c.name === PLANIT_CHANNEL_NAME);
  if (named) return named.id;
  const member = channels.find((c) => c.is_member);
  return member ? member.id : null;
}

/** Channel ids Jessica is a member of — all of them accept commands. */
export async function memberChannelIds(): Promise<string[]> {
  const channels = await listChannels().catch(() => [] as SlackChannel[]);
  return channels.filter((c) => c.is_member).map((c) => c.id);
}

/** Bot identity, granted scopes and channel memberships, for the admin panel. */
export async function botDiagnostics(): Promise<{
  bot: string;
  team: string;
  scopes: string[];
  channels: SlackChannel[];
}> {
  const res = await fetch(`${SLACK_API}/auth.test`, {
    headers: { Authorization: `Bearer ${slackBotToken()}` },
  });
  const scopes = (res.headers.get("x-oauth-scopes") ?? "").split(",").filter(Boolean);
  const auth = await res.json();
  if (!auth?.ok) throw new Error(`Slack auth.test error: ${auth?.error ?? "unknown"}`);
  return {
    bot: String(auth.user ?? "bot"),
    team: String(auth.team ?? ""),
    scopes,
    channels: await listChannels().catch(() => [] as SlackChannel[]),
  };
}

/** Open (or reuse) a DM channel with a Slack user. */
export async function openDm(slackUserId: string): Promise<string> {
  const data = await slackFetch("conversations.open", { body: { users: slackUserId } });
  return String(data.channel.id);
}

/** Download a file shared in Slack using the bot token. */
export async function downloadFile(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${slackBotToken()}` } });
  if (!res.ok) throw new Error(`Slack file download failed [${res.status}]`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Strip Slack formatting so the shared command parser sees plain text:
 * mentions, channel refs, links and smart punctuation.
 */
export function plainText(input: string): string {
  return String(input ?? "")
    .replace(/<@[A-Z0-9]+(\|[^>]+)?>/g, " ")
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, "$2")
    .replace(/<(https?:[^>]+)>/g, "$1")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\u00a0/g, " ")
    .trim();
}
