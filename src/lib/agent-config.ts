/**
 * Single source of truth for ElevenLabs agent wiring.
 *
 * Everything is read lazily inside functions — never at module scope — so
 * this file is safe to import from route modules that also ship to the client.
 */

const DEFAULT_AGENT_ID = "agent_9601kvxr28rrezbsa0d9wxtgbd3v";
const DEFAULT_PUBLIC_BASE = "https://planit-me.lovable.app";

/** Agent id for the current environment (dev agent when configured). */
export function agentId(): string {
  const dev = process.env["ELEVENLABS_DEV_AGENT_ID"];
  if (dev && isPreview()) return dev;
  return process.env["ELEVENLABS_AGENT_ID"] ?? DEFAULT_AGENT_ID;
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