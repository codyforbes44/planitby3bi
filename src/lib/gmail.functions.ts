import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { GmailAccount, GmailFullMessage, GmailListItem } from "@/lib/gmail.server";

const accountSchema = z.enum(["primary", "cron"]).default("primary");

async function ensureAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export const listGmailMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        q: z.string().max(200).optional(),
        labelId: z.string().max(64).default("INBOX"),
        maxResults: z.number().int().min(1).max(50).default(20),
        pageToken: z.string().optional(),
        account: accountSchema,
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }): Promise<{ messages: GmailListItem[]; nextPageToken: string | null }> => {
    await ensureAdmin(context.supabase, context.userId);
    const { gmailFetch, mapMessage } = await import("@/lib/gmail.server");
    const params = new URLSearchParams({ maxResults: String(data.maxResults) });
    if (data.labelId) params.set("labelIds", data.labelId);
    if (data.q) params.set("q", data.q);
    if (data.pageToken) params.set("pageToken", data.pageToken);
    const account = data.account as GmailAccount;
    const list = await gmailFetch(`/users/me/messages?${params.toString()}`, { account });
    const ids: string[] = (list?.messages ?? []).map((m: any) => String(m.id));
    const detailed = await Promise.all(
      ids.map((id) =>
        gmailFetch(
          `/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
          { account },
        ).then(mapMessage),
      ),
    );
    return { messages: detailed, nextPageToken: list?.nextPageToken ?? null };
  });

export const getGmailMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(128), account: accountSchema }).parse(d),
  )
  .handler(async ({ data, context }): Promise<GmailFullMessage> => {
    await ensureAdmin(context.supabase, context.userId);
    const { gmailFetch, mapFullMessage } = await import("@/lib/gmail.server");
    const msg = await gmailFetch(`/users/me/messages/${encodeURIComponent(data.id)}?format=full`, {
      account: data.account as GmailAccount,
    });
    return mapFullMessage(msg);
  });

export const modifyGmailMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().min(1).max(128),
        action: z.enum(["read", "unread", "star", "unstar", "archive", "trash"]),
        account: accountSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { gmailFetch } = await import("@/lib/gmail.server");
    const path = `/users/me/messages/${encodeURIComponent(data.id)}`;
    const account = data.account as GmailAccount;
    if (data.action === "trash") {
      await gmailFetch(`${path}/trash`, { method: "POST", account });
      return { ok: true };
    }
    const body =
      data.action === "read"
        ? { removeLabelIds: ["UNREAD"] }
        : data.action === "unread"
          ? { addLabelIds: ["UNREAD"] }
          : data.action === "star"
            ? { addLabelIds: ["STARRED"] }
            : data.action === "unstar"
              ? { removeLabelIds: ["STARRED"] }
              : { removeLabelIds: ["INBOX"] };
    await gmailFetch(`${path}/modify`, { method: "POST", body, account });
    return { ok: true };
  });

export const sendGmailReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        to: z.string().min(3).max(320),
        subject: z.string().min(1).max(300),
        body: z.string().min(1).max(20000),
        threadId: z.string().max(128).optional(),
        replyToMessageId: z.string().max(128).optional(),
        account: accountSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { gmailFetch, buildRawEmail, messageHeaderValue } = await import("@/lib/gmail.server");
    const account = data.account as GmailAccount;
    const messageId = data.replyToMessageId
      ? await messageHeaderValue(data.replyToMessageId, "Message-Id", account)
      : null;
    const raw = buildRawEmail({
      to: data.to,
      subject: data.subject,
      body: data.body,
      inReplyTo: messageId,
      references: messageId,
    });
    const sent = await gmailFetch(`/users/me/messages/send`, {
      method: "POST",
      body: { raw, ...(data.threadId ? { threadId: data.threadId } : {}) },
      account,
    });
    return { ok: true, id: String(sent?.id ?? "") };
  });