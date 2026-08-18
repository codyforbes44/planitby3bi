import { createFileRoute } from "@tanstack/react-router";

/**
 * Periodic parity drift monitor.
 *
 *   GET  /api/public/agent-parity  -> latest stored report
 *   POST /api/public/agent-parity  -> run a fresh check (pg_cron calls this)
 *
 * Guarded by AGENT_SYNC_ADMIN_TOKEN or the Supabase anon key (apikey header),
 * so pg_cron can invoke it without a custom secret.
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function authorized(request: Request): boolean {
  const token = process.env["AGENT_SYNC_ADMIN_TOKEN"];
  const auth = request.headers.get("authorization");
  if (token && auth === `Bearer ${token}`) return true;
  const apikey = request.headers.get("apikey");
  const anon =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"] ?? null;
  return Boolean(apikey && anon && apikey === anon);
}

export const Route = createFileRoute("/api/public/agent-parity")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!authorized(request)) return json({ error: "unauthorized" }, 401);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("agent_parity_reports")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) return json({ error: error.message }, 500);
        return json({ ok: true, report: data ?? null });
      },
      POST: async ({ request }) => {
        if (!authorized(request)) return json({ error: "unauthorized" }, 401);
        try {
          const url = new URL(request.url);
          const heal = url.searchParams.get("heal");
          if (heal === "1" || heal === "true") {
            const { runNightlyParityValidation } = await import("@/lib/agent-parity.server");
            const result = await runNightlyParityValidation();
            return json({ ok: true, ...result }, result.drifted_after ? 409 : 200);
          }
          const { runParityCheck } = await import("@/lib/agent-parity.server");
          const report = await runParityCheck();
          return json({ ok: true, ...report }, report.drifted ? 409 : 200);
        } catch (e) {
          return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
        }
      },
    },
  },
});