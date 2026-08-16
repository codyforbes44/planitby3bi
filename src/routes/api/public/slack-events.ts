import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Slack Events API endpoint for Jessica's custom Slack app.
 *
 * Verifies Slack's request signature over the raw body (5-minute window,
 * timing-safe compare), answers the URL-verification challenge, then acks
 * immediately and processes the event. The event id is unique in
 * slack_intake_log so Slack retries never double-apply a command.
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function verifySlack(raw: string, signature: string | null, timestamp: string | null): boolean {
  const secret = process.env["SLACK_SIGNING_SECRET"];
  if (!secret || !signature || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const expected =
    "v0=" + createHmac("sha256", secret).update(`v0:${timestamp}:${raw}`).digest("hex");
  const a = Buffer.from(signature.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export const Route = createFileRoute("/api/public/slack-events")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (
          !verifySlack(
            raw,
            request.headers.get("x-slack-signature"),
            request.headers.get("x-slack-request-timestamp"),
          )
        ) {
          return json({ error: "invalid signature" }, 401);
        }

        let payload: any;
        try {
          payload = JSON.parse(raw);
        } catch {
          return json({ error: "invalid body" }, 400);
        }

        if (payload.type === "url_verification") {
          return new Response(String(payload.challenge ?? ""), {
            status: 200,
            headers: { "Content-Type": "text/plain" },
          });
        }

        if (payload.type !== "event_callback" || !payload.event) return json({ ok: true });

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { handleSlackEvent } = await import("@/lib/slack-intake.server");
          const eventId = String(payload.event_id ?? `${payload.event.channel}-${payload.event.ts}`);
          const outcome = await handleSlackEvent(supabaseAdmin, payload.event, eventId);
          return json({ ok: true, handled: !!outcome, status: outcome?.status ?? "ignored" });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          console.error("slack event failed", message);
          // 200 keeps Slack from retrying a permanently failing command.
          return json({ ok: false, error: message });
        }
      },
    },
  },
});
