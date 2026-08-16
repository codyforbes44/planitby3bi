const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_mail/gmail/v1";

export type GmailHeaderMap = Record<string, string>;

export type GmailListItem = {
  id: string;
  threadId: string;
  from: string;
  fromEmail: string;
  to: string;
  subject: string;
  snippet: string;
  date: string | null;
  unread: boolean;
  starred: boolean;
  labelIds: string[];
};

export type GmailFullMessage = GmailListItem & { body: string };

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Connect the Gmail integration first.`);
  return value;
}

export type GmailAccount = "primary" | "cron";

const ACCOUNT_ENV: Record<GmailAccount, string> = {
  primary: "GOOGLE_MAIL_API_KEY",
  cron: "GOOGLE_MAIL_API_KEY_1",
};

export async function gmailFetch(
  path: string,
  init: { method?: string; body?: unknown; account?: GmailAccount } = {},
): Promise<any> {
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${requiredEnv("LOVABLE_API_KEY")}`,
      "X-Connection-Api-Key": requiredEnv(ACCOUNT_ENV[init.account ?? "primary"]),
      "Content-Type": "application/json",
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Gmail gateway request failed [${res.status}]: ${text}`);
    throw new Error(`Gmail request failed [${res.status}]: ${text}`);
  }
  return text ? JSON.parse(text) : {};
}

function headerMap(payload: any): GmailHeaderMap {
  const out: GmailHeaderMap = {};
  for (const h of payload?.headers ?? []) {
    if (h?.name) out[String(h.name).toLowerCase()] = String(h.value ?? "");
  }
  return out;
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(normalized);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>(\s*)/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBody(payload: any): string {
  const parts: { mime: string; data: string }[] = [];
  const walk = (node: any) => {
    if (!node) return;
    if (node.body?.data) parts.push({ mime: String(node.mimeType ?? ""), data: node.body.data });
    for (const child of node.parts ?? []) walk(child);
  };
  walk(payload);
  const plain = parts.find((p) => p.mime === "text/plain");
  if (plain) return decodeBase64Url(plain.data).trim();
  const html = parts.find((p) => p.mime === "text/html");
  if (html) return stripHtml(decodeBase64Url(html.data));
  return parts[0] ? decodeBase64Url(parts[0].data).trim() : "";
}

function parseAddress(raw: string): { name: string; email: string } {
  const match = raw.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: (match[1] ?? "").trim() || (match[2] ?? ""), email: (match[2] ?? "").trim() };
  return { name: raw.trim(), email: raw.trim() };
}

export function mapMessage(msg: any): GmailListItem {
  const h = headerMap(msg?.payload);
  const from = parseAddress(h["from"] ?? "");
  const labelIds: string[] = msg?.labelIds ?? [];
  return {
    id: String(msg?.id ?? ""),
    threadId: String(msg?.threadId ?? ""),
    from: from.name,
    fromEmail: from.email,
    to: h["to"] ?? "",
    subject: h["subject"] ?? "(no subject)",
    snippet: String(msg?.snippet ?? "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"'),
    date: msg?.internalDate ? new Date(Number(msg.internalDate)).toISOString() : null,
    unread: labelIds.includes("UNREAD"),
    starred: labelIds.includes("STARRED"),
    labelIds,
  };
}

export function mapFullMessage(msg: any): GmailFullMessage {
  return { ...mapMessage(msg), body: extractBody(msg?.payload) };
}

export function buildRawEmail(input: {
  to: string;
  subject: string;
  body: string;
  cc?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
}): string {
  const lines = [
    `To: ${input.to}`,
    ...(input.cc ? [`Cc: ${input.cc}`] : []),
    `Subject: ${input.subject}`,
    ...(input.inReplyTo ? [`In-Reply-To: ${input.inReplyTo}`] : []),
    ...(input.references ? [`References: ${input.references}`] : []),
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    input.body,
  ];
  const bytes = new TextEncoder().encode(lines.join("\r\n"));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function messageHeaderValue(
  id: string,
  name: string,
  account: GmailAccount = "primary",
): Promise<string | null> {
  const msg = await gmailFetch(
    `/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=${encodeURIComponent(name)}`,
    { account },
  );
  const h = headerMap(msg?.payload);
  return h[name.toLowerCase()] ?? null;
}