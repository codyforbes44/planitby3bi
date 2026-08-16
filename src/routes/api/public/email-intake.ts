import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron entry point for Jessica's inbox intake.
 *
 * Called every 15 minutes by pg_cron with the project apikey header. Reads new
 * mail in the agent inbox, executes the command in each subject line, replies
 * with the outcome and archives the thread.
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

export const Route = createFileRoute("/api/public/email-intake")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!authorized(request)) return json({ error: "unauthorized" }, 401);
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { processInbox } = await import("@/lib/email-intake.server");
          const result = await processInbox(supabaseAdmin);
          return json({ ok: true, ...result });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          console.error("email intake failed", message);
          return json({ ok: false, error: message }, 500);
        }
      },
    },
  },
});
