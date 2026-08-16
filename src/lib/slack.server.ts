/**
 * Slack client for Jessica (the agent identity in the workspace).
 *
 * All calls go through the Lovable connector gateway, so no provider token
 * ever lives in this codebase. The connection is a personal token for
 * planit.cron@gmail.com, which means messages post as Jessica.
 */
const GATEWAY_URL = "https://connector-gateway.lovable.dev/slack/api";

/** Channel Jessica listens to and replies in by default. */
export const DEFAULT_SLACK_CHANNEL = "plan-it";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Connect the Slack integration first.`);
  return value;
}

export async function slackFetch(
  method: string,
  init: { query?: Record<string, string | number | undefined>; body?: unknown } = {},
): Promise<any> {
  const qs = Object.entries(init.query ?? {})
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  const res = await fetch(`${GATEWAY_URL}/${method}${qs ? `?${qs}` : ""}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requiredEnv("LOVABLE_API_KEY")}`,
      "X-Connection-Api-Key": requiredEnv("SLACK_API_KEY"),
      ...(init.body === undefined ? {} : { "Content-Type": "application/json; charset=utf-8" }),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Slack gateway request failed [${res.status}]: ${text}`);
    throw new Error(`Slack request failed [${res.status}]: ${text}`);
  }
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Slack returned non-JSON for ${method}: ${text.slice(0, 200)}`);
  }
  if (data.ok === false) throw new Error(`Slack ${method} failed: ${data.error ?? "unknown error"}`);
  return data;
}

export type SlackChannel = { id: string; name: string; is_private: boolean; is_member: boolean };

/** Channels Jessica can see (public + private she belongs to). */
export async function listChannels(limit = 200): Promise<SlackChannel[]> {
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
        is_private: !!c.is_private,
        is_member: !!c.is_member,
      });
    }
    cursor = page.response_metadata?.next_cursor ?? "";
  } while (cursor && out.length < limit);
  return out;
}

export async function resolveChannelId(nameOrId: string): Promise<string> {
  const raw = nameOrId.replace(/^#/, "").trim();
  if (/^[CGD][A-Z0-9]{5,}$/.test(raw)) return raw;
  const target = raw.toLowerCase();
  const found = (await listChannels()).find((c) => c.name.toLowerCase() === target);
  if (!found) throw new Error(`Slack channel "${nameOrId}" not found or Jessica is not a member.`);
  return found.id;
}

export type SlackUser = { id: string; name: string; email: string | null; is_bot: boolean };

export async function userInfo(userId: string): Promise<SlackUser> {
  const data = await slackFetch("users.info", { query: { user: userId } });
  const u = data.user ?? {};
  return {
    id: String(u.id ?? userId),
    name: String(u.profile?.display_name || u.real_name || u.name || userId),
    email: u.profile?.email ? String(u.profile.email).toLowerCase() : null,
    is_bot: !!u.is_bot,
  };
}

export type SlackMessage = {
  ts: string;
  thread_ts: string | null;
  user: string | null;
  bot_id: string | null;
  text: string;
  subtype: string | null;
  files: { id: string; name: string; mimetype: string; url_private: string; size: number }[];
};

export async function channelHistory(
  channelId: string,
  opts: { oldest?: string; limit?: number } = {},
): Promise<SlackMessage[]> {
  const data = await slackFetch("conversations.history", {
    query: { channel: channelId, limit: opts.limit ?? 30, oldest: opts.oldest },
  });
  return (data.messages ?? []).map((m: any) => ({
    ts: String(m.ts),
    thread_ts: m.thread_ts ? String(m.thread_ts) : null,
    user: m.user ? String(m.user) : null,
    bot_id: m.bot_id ? String(m.bot_id) : null,
    text: String(m.text ?? ""),
    subtype: m.subtype ? String(m.subtype) : null,
    files: (m.files ?? []).map((f: any) => ({
      id: String(f.id),
      name: String(f.name ?? "file"),
      mimetype: String(f.mimetype ?? "application/octet-stream"),
      url_private: String(f.url_private_download ?? f.url_private ?? ""),
      size: Number(f.size ?? 0),
    })),
  }));
}

export async function postMessage(input: {
  channel: string;
  text: string;
  threadTs?: string | null;
}): Promise<{ ts: string; channel: string }> {
  const channel = await resolveChannelId(input.channel);
  const data = await slackFetch("chat.postMessage", {
    body: {
      channel,
      text: input.text,
      ...(input.threadTs ? { thread_ts: input.threadTs } : {}),
      unfurl_links: false,
    },
  });
  return { ts: String(data.ts ?? ""), channel };
}

/** Download a Slack-hosted file through the gateway (needs files:read). */
export async function downloadFile(urlPrivate: string): Promise<Uint8Array> {
  const res = await fetch(urlPrivate, {
    headers: {
      Authorization: `Bearer ${requiredEnv("LOVABLE_API_KEY")}`,
      "X-Connection-Api-Key": requiredEnv("SLACK_API_KEY"),
    },
  });
  if (!res.ok) throw new Error(`Slack file download failed [${res.status}]`);
  return new Uint8Array(await res.arrayBuffer());
}
