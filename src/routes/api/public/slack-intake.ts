import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron entry point for Jessica's Slack channel intake.
 *
 * Called every 5 minutes by pg_cron with the project apikey header. Reads new
 * messages in the plan-it channel, executes any command it finds and replies
 * in thread with the outcome.
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function authorized(request: Request): boolean {
  const anon = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
  const admin = process.env["AGENT_SYNC_ADMIN_TOKEN"];
  const apikey = request.headers.get("apikey");
  const auth = request.headers.get("authorization");
  if (anon && (apikey === anon || auth === `Bearer ${anon}`)) return true;
  if (admin && auth === `Bearer ${admin}`) return true;
  return false;
}

export const Route = createFileRoute("/api/public/slack-intake")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!authorized(request)) return json({ error: "unauthorized" }, 401);
        try {
          const body = await request.json().catch(() => ({}) as any);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { processSlackChannel } = await import("@/lib/slack-intake.server");
          const result = await processSlackChannel(supabaseAdmin, {
            channel: typeof body?.channel === "string" ? body.channel : undefined,
          });
          return json({ ok: true, ...result });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          console.error("slack intake failed", message);
          return json({ ok: false, error: message }, 500);
        }
      },
    },
  },
});
