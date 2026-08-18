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

async function authorized(request: Request): Promise<boolean> {
  const apikey = request.headers.get("apikey");
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const presented = apikey ?? bearer;
  if (!presented) return false;

  const known = [
    process.env["SUPABASE_PUBLISHABLE_KEY"],
    process.env["AGENT_SYNC_ADMIN_TOKEN"],
  ].filter(Boolean) as string[];
  if (known.includes(presented)) return true;

  // pg_cron sends the project's API key — let the backend validate it for us.
  const url = process.env["SUPABASE_URL"];
  if (!url) return false;
  try {
    const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: presented } });
    return res.ok;
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/outbound-retry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await authorized(request))) return json({ error: "unauthorized" }, 401);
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
