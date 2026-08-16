import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function ensureAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export type SlackIntakeLogRow = {
  id: string;
  channel: string;
  message_ts: string;
  sender: string;
  text: string;
  command: string | null;
  status: string;
  detail: string;
  created_at: string;
};

export type SlackChannelMessage = {
  ts: string;
  author: string;
  text: string;
  isJessica: boolean;
};

/** Recent messages in a channel Jessica belongs to. */
export const listSlackMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ channel: z.string().min(1).default("plan-it"), limit: z.number().int().min(1).max(50).default(25) })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }): Promise<SlackChannelMessage[]> => {
    await ensureAdmin(context.supabase, context.userId);
    const { resolveChannelId, channelHistory, userInfo } = await import("@/lib/slack.server");
    const channelId = await resolveChannelId(data.channel);
    const messages = await channelHistory(channelId, { limit: data.limit });
    const names = new Map<string, string>();
    const out: SlackChannelMessage[] = [];
    for (const m of messages) {
      let author = "Jessica";
      if (m.user) {
        if (!names.has(m.user)) names.set(m.user, (await userInfo(m.user)).name);
        author = names.get(m.user)!;
      }
      out.push({ ts: m.ts, author, text: m.text, isJessica: !m.user || !!m.bot_id });
    }
    return out;
  });

/** Post a message into a Slack channel as Jessica. */
export const sendSlackMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        channel: z.string().min(1).default("plan-it"),
        text: z.string().min(1).max(3000),
        threadTs: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { postMessage } = await import("@/lib/slack.server");
    return postMessage({ channel: data.channel, text: data.text, threadTs: data.threadTs ?? null });
  });

/** Run the Slack command pass on demand ("Process now"). */
export const processSlackIntake = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ channel: z.string().min(1).default("plan-it") }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { processSlackChannel } = await import("@/lib/slack-intake.server");
    const result = await processSlackChannel(supabaseAdmin, { channel: data.channel });
    return { processed: result.processed, results: result.results };
  });

export const listSlackIntakeLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(50).default(15) }).parse(d ?? {}),
  )
  .handler(async ({ data, context }): Promise<SlackIntakeLogRow[]> => {
    const { data: rows, error } = await context.supabase
      .from("slack_intake_log")
      .select("id,channel,message_ts,sender,text,command,status,detail,created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []) as SlackIntakeLogRow[];
  });
