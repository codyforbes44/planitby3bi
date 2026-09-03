/**
 * Shared voice-session helpers (server only).
 *
 * A voice session binds a conversation to a plan.It user so the tool webhook
 * never has to trust a `user_id` sent by the agent. Raw tokens are never
 * stored — only their SHA-256 hash.
 */
import { VOICE_SESSION_TTL_MIN } from "./agent-config";

/** SHA-256 hex. */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** E.164-ish normalization: digits only, US "1" prefix assumed. */
export function normalizePhone(raw: string): string | null {
  const digits = String(raw ?? "").replace(/\D+/g, "");
  if (digits.length < 10) return null;
  return `+1${digits.slice(-10)}`;
}

/** Find the plan.It user whose profile phone matches this number. */
export async function userIdByPhone(s: any, e164: string): Promise<string | null> {
  const ten = e164.slice(-10);
  const { data, error } = await s
    .from("profiles")
    .select("user_id, phone")
    .not("phone", "is", null)
    .limit(500);
  if (error || !Array.isArray(data)) return null;
  const hit = data.find((r: any) => normalizePhone(String(r.phone ?? ""))?.slice(-10) === ten);
  return hit?.user_id ?? null;
}

/**
 * Mint a short-lived voice session for a user. Vault stays locked.
 * Returns the raw token (hand to the agent) and the conversation id used.
 */
export async function mintVoiceSession(
  userId: string,
  conversationId?: string | null,
): Promise<{ sessionToken: string; conversationId: string }> {
  const sessionToken =
    crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const convId = conversationId && conversationId.trim() ? conversationId : crypto.randomUUID();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("voice_sessions").insert({
    user_id: userId,
    token_hash: await sha256Hex(sessionToken),
    expires_at: new Date(Date.now() + VOICE_SESSION_TTL_MIN * 60_000).toISOString(),
    conversation_id: convId,
  });
  if (error) throw new Error(`Could not start voice session: ${error.message}`);
  return { sessionToken, conversationId: convId };
}
