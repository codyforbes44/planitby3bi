import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { VOICE_SESSION_TTL_MIN, VOICE_VAULT_TTL_MIN } from "@/lib/agent-config";

/** SHA-256 hex — used so raw session tokens are never stored. */
async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Mint a short-lived WebRTC conversation token for the configured ElevenLabs agent.
 * The user must be signed in. The API key never leaves the server.
 *
 * Also mints a short-lived voice *session token*. Every tool webhook call must
 * carry it; the dispatcher resolves the acting user from that row instead of
 * trusting a user_id sent by the agent.
 */
export const getElevenLabsToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error("ElevenLabs is not connected");

    // Agent assigned to *this* user (or the configured platform default).
    // Never another account's agent.
    const { requireAgentForUser } = await import("@/lib/agent-assignments.server");
    const resolvedAgent = await requireAgentForUser(context.userId);
    const id = resolvedAgent.agentId;
    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${id}`,
      { headers: { "xi-api-key": apiKey } },
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`ElevenLabs token failed: ${res.status} ${body}`);
    }
    const { token } = (await res.json()) as { token: string };
    // Look up role + email so the agent knows the caller's access level
    // and can offer admin tooling only when appropriate.
    const [{ data: isAdminRow }, { data: claims }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      Promise.resolve({ data: context.claims }),
    ]);
    const isAdmin = !!isAdminRow;
    const email = (claims as any)?.email ?? "";

    // Mint the session token bound to this signed-in user.
    const sessionToken = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const conversationId = crypto.randomUUID();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("voice_sessions").insert({
      user_id: context.userId,
      token_hash: await sha256Hex(sessionToken),
      expires_at: new Date(Date.now() + VOICE_SESSION_TTL_MIN * 60_000).toISOString(),
      conversation_id: conversationId,
    });
    if (error) throw new Error(`Could not start voice session: ${error.message}`);

    return {
      token,
      userId: context.userId,
      agentId: id,
      agentLabel: resolvedAgent.label,
      agentAssigned: resolvedAgent.assigned,
      isAdmin,
      email,
      sessionToken,
      conversationId,
    };
  });

/**
 * Unlock private/vault reads for an active voice session. Requires the
 * signed-in user (so a leaked webhook secret can never unlock anything) and
 * the vault PIN when one is configured.
 */
export const unlockVoiceVault = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ sessionToken: z.string().min(16), pin: z.string().max(64).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pinRow } = await supabaseAdmin
      .from("vault_pins").select("pin_hash").eq("user_id", context.userId).maybeSingle();
    if (pinRow?.pin_hash) {
      const hash = await sha256Hex(`planit-vault::${data.pin ?? ""}`);
      if (hash !== pinRow.pin_hash) return { ok: false as const, reason: "bad_pin" };
    }
    const until = new Date(Date.now() + VOICE_VAULT_TTL_MIN * 60_000).toISOString();
    const { error } = await supabaseAdmin
      .from("voice_sessions")
      .update({ vault_unlocked_until: until })
      .eq("token_hash", await sha256Hex(data.sessionToken))
      .eq("user_id", context.userId)
      .is("revoked_at", null);
    if (error) throw new Error(error.message);
    return { ok: true as const, until, minutes: VOICE_VAULT_TTL_MIN };
  });

/** Revoke a voice session as soon as the call ends. */
export const endVoiceSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ sessionToken: z.string().min(16) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("voice_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token_hash", await sha256Hex(data.sessionToken))
      .eq("user_id", context.userId);
    return { ok: true as const };
  });