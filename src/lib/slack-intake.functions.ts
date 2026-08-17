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
export const getAgentBrainInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { DISPATCHER_TOOLS, SLACK_BLOCKED_TOOLS, slackTools, buildSystemPrompt } = await import(
      "@/lib/agent-catalog"
    );
    const { BRAIN_MODEL } = await import("@/lib/assistant-brain.server");
    const prompt = buildSystemPrompt("slack");
    const { data: rows } = await context.supabase
      .from("slack_intake_log")
      .select("created_at,status")
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(1);
    return {
      model: BRAIN_MODEL,
      catalog: "shared agent catalog (voice · chatbot · Slack)",
      totalTools: DISPATCHER_TOOLS.length,
      slackTools: slackTools().length,
      blockedTools: Array.from(SLACK_BLOCKED_TOOLS).length,
      promptChars: prompt.length,
      lastAnswerAt: (rows?.[0]?.created_at as string | undefined) ?? null,
    };
  });

/** Slack wiring status for the admin panel. */
export const getSlackStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const configured = !!process.env["SLACK_BOT_TOKEN"] && !!process.env["SLACK_SIGNING_SECRET"];
    const { data: eventRows } = await context.supabase
      .from("slack_intake_log")
      .select("created_at")
      .not("event_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1);
    const lastEventAt = (eventRows?.[0]?.created_at as string | undefined) ?? null;
    const { data: links } = await context.supabase
      .from("slack_user_links")
      .select("slack_user_id,slack_email,note");
    const requestUrl = "https://planit-me.lovable.app/api/public/slack-events";
    if (!configured) {
      return {
        configured: false,
        channel: null as string | null,
        bot: null as string | null,
        scopes: [] as string[],
        channels: [] as { id: string; name: string; is_member: boolean }[],
        lastEventAt,
        links: links ?? [],
        requestUrl,
      };
    }
    try {
      const { botDiagnostics, planitChannelId } = await import("@/lib/slack.server");
      const diag = await botDiagnostics();
      const channel = await planitChannelId();
      return {
        configured: true,
        bot: diag.bot,
        team: diag.team,
        scopes: diag.scopes,
        channels: diag.channels.map((c) => ({
          id: c.id,
          name: c.name,
          is_member: c.is_member,
        })),
        channel,
        lastEventAt,
        links: links ?? [],
        requestUrl,
      };
    } catch (e) {
      return {
        configured: true,
        error: e instanceof Error ? e.message : String(e),
        bot: null,
        channel: null,
        scopes: [] as string[],
        channels: [] as { id: string; name: string; is_member: boolean }[],
        lastEventAt,
        links: links ?? [],
        requestUrl,
      };
    }
  });

/** DM Jessica's own test message to the requesting admin's linked Slack user. */
export const sendSlackTestDm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data: link } = await context.supabase
      .from("slack_user_links")
      .select("slack_user_id,slack_email")
      .eq("user_id", context.userId)
      .maybeSingle();
    const { openDm, postMessage, lookupByEmail } = await import("@/lib/slack.server");
    let slackUser = (link?.slack_user_id as string | undefined) ?? null;
    if (!slackUser && link?.slack_email) slackUser = await lookupByEmail(String(link.slack_email));
    if (!slackUser) throw new Error("No Slack user is linked to your account yet.");
    const channel = await openDm(slackUser);
    const sent = await postMessage({
      channel,
      text: "Test from plan.It — I'm listening. Try `add todo: test from slack`.",
    });
    return { ok: true, channel, ts: sent.ts };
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
