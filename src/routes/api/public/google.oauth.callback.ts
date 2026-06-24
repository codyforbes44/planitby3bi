import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/google/oauth/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const err = url.searchParams.get("error");
        const origin = `${url.protocol}//${url.host}`;
        const back = `${origin}/appointments`;

        if (err) return redirectHtml(`${back}?google=error&reason=${encodeURIComponent(err)}`);
        if (!code || !state) return redirectHtml(`${back}?google=error&reason=missing_code`);

        try {
          const { verifyState, exchangeCode, fetchUserEmail, saveTokens } = await import(
            "@/lib/google-calendar.server"
          );
          const parsed = await verifyState(state);
          if (!parsed) return redirectHtml(`${back}?google=error&reason=bad_state`);
          const tokens = await exchangeCode(code, origin);
          const email = await fetchUserEmail(tokens.access_token);
          await saveTokens(parsed.uid, tokens, email);
          return redirectHtml(`${back}?google=connected`);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "unknown";
          return redirectHtml(`${back}?google=error&reason=${encodeURIComponent(msg)}`);
        }
      },
    },
  },
});

function redirectHtml(to: string): Response {
  return new Response(
    `<!doctype html><meta http-equiv="refresh" content="0;url=${escape(to)}"><a href="${escape(to)}">Continue</a>`,
    { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}