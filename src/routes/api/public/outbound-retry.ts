import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron endpoint that works the outbound-call retry queue: re-verifies the
 * agent/number binding, repairs drift, and re-places or reschedules any call
 * whose preflight previously failed.
 *
 *   POST /api/public/outbound-retry   (apikey header, called by pg_cron)
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function authorized(request: Request): boolean {
  const expected = [
    process.env["SUPABASE_PUBLISHABLE_KEY"],
    process.env["SUPABASE_ANON_KEY"],
    process.env["AGENT_SYNC_ADMIN_TOKEN"],
  ].filter(Boolean) as string[];
  const apikey = request.headers.get("apikey");
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return expected.some((k) => k === apikey || k === bearer);
}

export const Route = createFileRoute("/api/public/outbound-retry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!authorized(request)) return json({ error: "unauthorized" }, 401);
        try {
          const { runOutboundRetryQueue } = await import("@/lib/outbound-calls.server");
          const result = await runOutboundRetryQueue();
          return json({ ok: true, ...result });
        } catch (e: any) {
          console.error("outbound-retry failed:", e?.message ?? e);
          return json({ ok: false, error: String(e?.message ?? e) }, 500);
        }
      },
    },
  },
});
