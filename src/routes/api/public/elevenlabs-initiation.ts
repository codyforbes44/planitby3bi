/**
 * ElevenLabs conversation-initiation webhook.
 *
 * Called by ElevenLabs at the start of a telephony conversation (inbound or
 * outbound). We identify the human on the line by phone number, mint a voice
 * session bound to that plan.It user, and return it as dynamic variables so the
 * agent's tool calls carry a real `session_token`.
 *
 * The in-app WebRTC bubble does not use this route — it mints its own session.
 */
import { createFileRoute } from "@tanstack/react-router";
import { ADMIN_AGENT_PHONE_NUMBER } from "@/lib/agent-config";
import { mintVoiceSession, normalizePhone, userIdByPhone } from "@/lib/voice-session.server";

function pick(body: any, keys: string[]): string | null {
  const seen = new Set<any>();
  const walk = (node: any, depth: number): string | null => {
    if (!node || typeof node !== "object" || depth > 4 || seen.has(node)) return null;
    seen.add(node);
    for (const [k, v] of Object.entries(node)) {
      const flat = k.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (keys.includes(flat) && (typeof v === "string" || typeof v === "number")) {
        const s = String(v).trim();
        if (s) return s;
      }
    }
    for (const v of Object.values(node)) {
      const nested = walk(v, depth + 1);
      if (nested) return nested;
    }
    return null;
  };
  return walk(body, 0);
}

function emptyResponse(conversationId: string) {
  return Response.json({
    type: "conversation_initiation_client_data",
    dynamic_variables: {
      session_token: "",
      conversation_id: conversationId,
      user_id: "",
      user_email: "",
      is_admin: "false",
      access_level: "user",
    },
  });
}

export const Route = createFileRoute("/api/public/elevenlabs-initiation")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["ELEVENLABS_TOOL_SECRET"];
        const bearer = request.headers.get("x-tool-bearer");
        if (!secret || !bearer || bearer !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }

        let body: any = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }

        const conversationId = pick(body, ["conversationid"]) ?? "";
        const callerRaw = pick(body, ["callerid", "fromnumber", "from", "caller"]);
        const calledRaw = pick(body, ["callednumber", "tonumber", "to", "called", "agentnumber"]);
        const caller = callerRaw ? normalizePhone(callerRaw) : null;
        const called = calledRaw ? normalizePhone(calledRaw) : null;
        const line = normalizePhone(ADMIN_AGENT_PHONE_NUMBER);

        let human: string | null = null;
        if (called && line && called === line) human = caller; // inbound
        else if (caller && line && caller === line) human = called; // outbound

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let userId: string | null = null;
        if (human) userId = await userIdByPhone(supabaseAdmin, human);
        if (!userId) {
          for (const candidate of [caller, called]) {
            if (!candidate) continue;
            userId = await userIdByPhone(supabaseAdmin, candidate);
            if (userId) break;
          }
        }
        if (!userId) return emptyResponse(conversationId);

        let sessionToken = "";
        let convId = conversationId;
        try {
          const minted = await mintVoiceSession(userId, conversationId);
          sessionToken = minted.sessionToken;
          convId = minted.conversationId;
        } catch (e: any) {
          console.error("[elevenlabs-initiation] session mint failed:", e?.message ?? e);
          return emptyResponse(conversationId);
        }

        let isAdmin = false;
        try {
          const { data } = await supabaseAdmin.rpc("has_role", {
            _user_id: userId,
            _role: "admin",
          });
          isAdmin = !!data;
        } catch {
          isAdmin = false;
        }

        let email = "";
        try {
          const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
          email = data?.user?.email ?? "";
        } catch {
          email = "";
        }

        return Response.json({
          type: "conversation_initiation_client_data",
          dynamic_variables: {
            session_token: sessionToken,
            conversation_id: convId,
            user_id: userId,
            user_email: email,
            is_admin: isAdmin ? "true" : "false",
            access_level: isAdmin ? "admin" : "user",
          },
        });
      },
    },
  },
});
