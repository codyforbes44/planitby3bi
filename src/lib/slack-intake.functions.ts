import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function ensureAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export type SlackIntakeRow = {
  id: string;
  channel: string;
  channel_type: string | null;
  slack_user: string;
  sender: string;
  text: string;
  command: string | null;
  status: string;
  detail: string;
  created_at: string;
};

export const listSlackIntakeLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(50).default(15) }).parse(d ?? {}),
  )
  .handler(async ({ data, context }): Promise<SlackIntakeRow[]> => {
    const { data: rows, error } = await context.supabase
      .from("slack_intake_log")
      .select("id,channel,channel_type,slack_user,sender,text,command,status,detail,created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []) as SlackIntakeRow[];
  });

/** Slack wiring status for the admin panel. */
export const getSlackStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const configured = !!process.env["SLACK_BOT_TOKEN"] && !!process.env["SLACK_SIGNING_SECRET"];
    if (!configured) {
      return { configured: false, channel: null as string | null, bot: null as string | null };
    }
    try {
      const { slackFetch, planitChannelId } = await import("@/lib/slack.server");
      const auth = await slackFetch("auth.test");
      const channel = await planitChannelId();
      return {
        configured: true,
        bot: String(auth?.user ?? "bot"),
        team: String(auth?.team ?? ""),
        channel,
      };
    } catch (e) {
      return {
        configured: true,
        error: e instanceof Error ? e.message : String(e),
        bot: null,
        channel: null,
      };
    }
  });

/** Post a test message into #plan-it so wiring can be verified from the app. */
export const sendSlackTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ text: z.string().trim().min(1).max(500).default("plan.It is connected. 👋") }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { planitChannelId, postMessage } = await import("@/lib/slack.server");
    const channel = await planitChannelId();
    if (!channel) throw new Error("Could not find the #plan-it channel — invite Jessica to it first.");
    const sent = await postMessage({ channel, text: data.text });
    return { ok: true, channel, ts: sent.ts };
  });
