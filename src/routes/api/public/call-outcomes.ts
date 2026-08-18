import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron endpoint that closes the loop on outbound agent calls:
 *  - polls finished conversations, saving transcripts (voicemail text separately)
 *  - dials the callbacks that came due for still-unresolved items
 *
 *   POST /api/public/call-outcomes   (apikey header, called by pg_cron)
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function authorized(request: Request): Promise<boolean> {
  const presented =
    request.headers.get("apikey") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!presented) return false;
  const known = [process.env["SUPABASE_PUBLISHABLE_KEY"], process.env["AGENT_SYNC_ADMIN_TOKEN"]].filter(
    Boolean,
  ) as string[];
  if (known.includes(presented)) return true;
  const url = process.env["SUPABASE_URL"];
  if (!url) return false;
  try {
    const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: presented } });
    return res.ok;
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/call-outcomes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await authorized(request))) return json({ error: "unauthorized" }, 401);
        try {
          const { pollCallOutcomes, runCallbackQueue } = await import("@/lib/voicemail.server");
          const outcomes = await pollCallOutcomes();
          const callbacks = await runCallbackQueue();
          return json({ ok: true, outcomes, callbacks });
        } catch (e: any) {
          console.error("call-outcomes failed:", e?.message ?? e);
          return json({ ok: false, error: String(e?.message ?? e) }, 500);
        }
      },
    },
  },
});
