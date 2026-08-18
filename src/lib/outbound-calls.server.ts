/**
 * Outbound telephony for the plan.It voice agent.
 *
 * Two modes, both driven by ElevenLabs Convai + the assigned Twilio number:
 *  - "now"       -> POST /v1/convai/twilio/outbound-call (dials immediately)
 *  - scheduled   -> POST /v1/convai/batch-calling/submit with
 *                   scheduled_time_unix (ElevenLabs dials at that time)
 */
import { resolveAgentForUser } from "./agent-assignments.server";

export type OutboundResult = {
  mode: "immediate" | "scheduled";
  to_number: string;
  scheduled_at: string | null;
  conversation_id?: string | null;
  batch_id?: string | null;
  provider_status: number;
};

function apiKey(): string {
  const key = process.env["ELEVENLABS_API_KEY"];
  if (!key) throw new Error("ELEVENLABS_API_KEY is not configured");
  return key;
}

/** Normalize a spoken/typed number to E.164 (US default). */
export function toE164(raw: string): string {
  const trimmed = String(raw).trim();
  if (trimmed.startsWith("+")) {
    const d = trimmed.slice(1).replace(/\D/g, "");
    if (d.length < 8) throw new Error(`Invalid phone number: ${raw}`);
    return `+${d}`;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  throw new Error(`Invalid phone number: ${raw}`);
}

async function el(path: string, body: unknown) {
  const res = await fetch(`https://api.elevenlabs.io${path}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey(), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = text;
  try { parsed = JSON.parse(text); } catch { /* keep text */ }
  if (!res.ok) {
    throw new Error(`ElevenLabs telephony failed [${res.status}]: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  }
  return { status: res.status, body: parsed };
}

/** Errors worth retrying instead of surfacing to the caller. */
export function isTransientTelephonyError(message: string): boolean {
  return (
    /\[(408|409|423|425|429|5\d\d)\]/.test(message) ||
    /timed? ?out|fetch failed|network|socket|temporar|econn|rate limit/i.test(message)
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Place or schedule an outbound agent call.
 * `whenIso` omitted / in the past => dial immediately.
 */
export async function placeOutboundCall(opts: {
  toNumber: string;
  whenIso?: string | null;
  purpose?: string | null;
  contactName?: string | null;
  userId: string;
  firstMessage?: string | null;
  documents?: Array<{ title: string; file_name: string; url?: string | null; summary?: string | null }>;
}): Promise<OutboundResult> {
  const to_number = toE164(opts.toNumber);
  // Use the agent assigned to this user; never borrow another account's agent.
  const resolvedAgent = await resolveAgentForUser(opts.userId);
  if (!resolvedAgent.agentId) {
    throw new Error(
      "No voice agent is assigned to this account yet, so outbound calls can't be placed. An administrator can assign one in Admin → Agents.",
    );
  }
  if (!resolvedAgent.phoneNumberId) {
    throw new Error(
      "No outbound phone number is assigned to this account yet. An administrator can attach one in Admin → Agents.",
    );
  }
  const agent_id = resolvedAgent.agentId;
  const agent_phone_number_id = resolvedAgent.phoneNumberId;

  // Preflight: make sure the number exists, is outbound-capable, and is still
  // attached to this agent. If the assignment drifted we repair it in place,
  // and only fail (with a machine-readable diagnosis) when it still isn't ready.
  const heal = await healOutboundReadiness(opts.userId);
  if (!heal.readiness.ok) {
    throw new OutboundNotReadyError(heal.readiness, heal.actions);
  }

  const dynamic_variables: Record<string, string> = {
    outbound_purpose: opts.purpose ?? "",
    outbound_contact: opts.contactName ?? "",
    user_id: opts.userId,
  };

  const docs = opts.documents ?? [];
  if (docs.length) {
    dynamic_variables.outbound_documents = docs
      .map(
        (d, i) =>
          `${i + 1}. ${d.title} (${d.file_name})` +
          (d.summary ? ` — ${d.summary}` : "") +
          (d.url ? ` — link: ${d.url}` : ""),
      )
      .join("\n");
    dynamic_variables.outbound_document_count = String(docs.length);
  }

  const whenMs = opts.whenIso ? Date.parse(opts.whenIso) : NaN;
  const scheduleIt = Number.isFinite(whenMs) && whenMs - Date.now() > 60_000;

  if (!scheduleIt) {
    const r = await withTelephonyRetry(() =>
      el("/v1/convai/twilio/outbound-call", {
        agent_id,
        agent_phone_number_id,
        to_number,
        conversation_initiation_client_data: {
          dynamic_variables,
          ...(opts.firstMessage ? { conversation_config_override: { agent: { first_message: opts.firstMessage } } } : {}),
        },
      }),
    );
    return {
      mode: "immediate",
      to_number,
      scheduled_at: null,
      conversation_id: r.body?.conversation_id ?? null,
      provider_status: r.status,
    };
  }

  const r = await withTelephonyRetry(() =>
    el("/v1/convai/batch-calling/submit", {
      call_name: `planit-${opts.contactName ?? "call"}-${Date.now()}`.slice(0, 60),
      agent_id,
      agent_phone_number_id,
      scheduled_time_unix: Math.floor(whenMs / 1000),
      recipients: [{ phone_number: to_number, conversation_initiation_client_data: { dynamic_variables } }],
    }),
  );
  return {
    mode: "scheduled",
    to_number,
    scheduled_at: new Date(whenMs).toISOString(),
    batch_id: r.body?.id ?? r.body?.batch_id ?? null,
    provider_status: r.status,
  };
}

/** Cancel a previously scheduled batch call. */
export async function cancelOutboundCall(batchId: string) {
  const r = await el(`/v1/convai/batch-calling/${encodeURIComponent(batchId)}/cancel`, {});
  return { cancelled: true, batch_id: batchId, provider_status: r.status };
}

async function elGet(path: string) {
  const res = await fetch(`https://api.elevenlabs.io${path}`, {
    headers: { "xi-api-key": apiKey() },
  });
  const text = await res.text();
  let parsed: any = text;
  try { parsed = JSON.parse(text); } catch { /* keep text */ }
  return { ok: res.ok, status: res.status, body: parsed };
}

export type OutboundReadiness = {
  ok: boolean;
  agent_id: string | null;
  agent_name: string | null;
  agent_ok: boolean;
  phone_number_id: string | null;
  phone_number: string | null;
  provider: string | null;
  supports_outbound: boolean;
  assigned_agent_id: string | null;
  assigned_agent_name: string | null;
  assignment_matches: boolean;
  problems: string[];
};

/**
 * Live readiness check: does this user have an agent + number that ElevenLabs
 * will actually dial from? Never throws — returns the diagnosis.
 */
export async function checkOutboundReadiness(userId: string): Promise<OutboundReadiness> {
  const problems: string[] = [];
  const out: OutboundReadiness = {
    ok: false,
    agent_id: null,
    agent_name: null,
    agent_ok: false,
    phone_number_id: null,
    phone_number: null,
    provider: null,
    supports_outbound: false,
    assigned_agent_id: null,
    assigned_agent_name: null,
    assignment_matches: false,
    problems,
  };

  let resolved: { agentId: string | null; phoneNumberId: string | null };
  try {
    resolved = await resolveAgentForUser(userId);
  } catch (e: any) {
    problems.push(e?.message ?? "Could not resolve the assigned voice agent.");
    return out;
  }
  out.agent_id = resolved.agentId ?? null;
  out.phone_number_id = resolved.phoneNumberId ?? null;
  if (!out.agent_id) problems.push("No voice agent is assigned to this account.");
  if (!out.phone_number_id) problems.push("No outbound phone number is assigned to this account.");
  if (!out.agent_id || !out.phone_number_id) return out;

  const agentRes = await elGet(`/v1/convai/agents/${encodeURIComponent(out.agent_id)}`);
  out.agent_ok = agentRes.ok;
  out.agent_name = agentRes.ok ? (agentRes.body?.name ?? null) : null;
  if (!agentRes.ok) problems.push(`Agent lookup failed [${agentRes.status}] — the agent may have been deleted.`);

  const numbers = await elGet("/v1/convai/phone-numbers");
  if (!numbers.ok || !Array.isArray(numbers.body)) {
    problems.push(`Phone number lookup failed [${numbers.status}].`);
    return out;
  }
  const match = numbers.body.find((n: any) => n?.phone_number_id === out.phone_number_id);
  if (!match) {
    problems.push("The assigned phone number no longer exists on the telephony account.");
    return out;
  }
  out.phone_number = match.phone_number ?? null;
  out.provider = match.provider ?? null;
  out.supports_outbound = Boolean(match.supports_outbound);
  out.assigned_agent_id = match.assigned_agent?.agent_id ?? null;
  out.assigned_agent_name = match.assigned_agent?.agent_name ?? null;
  out.assignment_matches = out.assigned_agent_id === out.agent_id;

  if (!out.supports_outbound) problems.push(`${out.phone_number ?? "This number"} is not enabled for outbound calling.`);
  if (!out.assignment_matches) {
    problems.push(
      `${out.phone_number ?? "This number"} is attached to a different agent (${out.assigned_agent_name ?? out.assigned_agent_id ?? "unknown"}).`,
    );
  }

  out.ok = problems.length === 0;
  return out;
}
