/**
 * Single source of truth for ElevenLabs agent wiring.
 *
 * Everything is read lazily inside functions — never at module scope — so
 * this file is safe to import from route modules that also ship to the client.
 */

const DEFAULT_PUBLIC_BASE = "https://planit-me.lovable.app";

/**
 * The "Jessica" agent + Twilio number. These belong to the admin account's
 * `agent_assignments` row — they are NOT the platform-wide default. Kept here
 * only so admin diagnostics and the sync job have a last-resort target when no
 * platform agent is configured through the environment.
 */
export const ADMIN_AGENT_ID = "agent_9601kvxr28rrezbsa0d9wxtgbd3v";
export const ADMIN_AGENT_PHONE_NUMBER_ID = "phnum_8501kzwjrce8fs8rmz2em867qen2";
export const ADMIN_AGENT_PHONE_NUMBER = "+18175338844";

/**
 * Platform default agent, or null when none is configured. Users without an
 * assignment must NOT silently inherit another account's agent/persona, so
 * this deliberately returns null instead of falling back to Jessica.
 */
export function platformAgentId(): string | null {
  const dev = process.env["ELEVENLABS_DEV_AGENT_ID"];
  if (dev && isPreview()) return dev;
  return process.env["ELEVENLABS_AGENT_ID"] ?? null;
}

/** Platform default telephony number id, or null when none is configured. */
export function platformPhoneNumberId(): string | null {
  return process.env["ELEVENLABS_PHONE_NUMBER_ID"] ?? null;
}

/**
 * Agent id used for workspace-level maintenance (tool registry sync, admin
 * diagnostics). Never use this to serve a user — call
 * `resolveAgentForUser()` instead.
 */
export function agentId(): string {
  return platformAgentId() ?? ADMIN_AGENT_ID;
}

/** Public base URL ElevenLabs should call back into. */
export function publicBaseUrl(): string {
  return (process.env["AGENT_PUBLIC_BASE_URL"] ?? DEFAULT_PUBLIC_BASE).replace(/\/+$/, "");
}

/** Absolute URL of the single tool dispatcher webhook. */
export function toolWebhookUrl(): string {
  return `${publicBaseUrl()}/api/public/agent-tools`;
}

function isPreview(): boolean {
  const base = process.env["AGENT_PUBLIC_BASE_URL"] ?? "";
  return base.includes("-dev.lovable.app") || base.includes("id-preview");
}

/** Minutes a minted voice session stays valid. */
export const VOICE_SESSION_TTL_MIN = 30;
/** Minutes a vault/private unlock stays valid inside a voice session. */
export const VOICE_VAULT_TTL_MIN = 15;