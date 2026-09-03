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

  // Make sure an unanswered call leaves a voicemail instead of hanging up.
  try {
    const { ensureVoicemailForUser } = await import("./voicemail.server");
    await ensureVoicemailForUser(opts.userId, opts.purpose ?? null);
  } catch (e: any) {
    console.error("voicemail config skipped:", e?.message ?? e);
  }

  // Bind this call to a real voice session so the agent's tool calls carry a
  // valid session_token instead of relying on a bare user_id.
  const { mintVoiceSession } = await import("./voice-session.server");
  let session = { sessionToken: "", conversationId: "" };
  try {
    session = await mintVoiceSession(opts.userId, null);
  } catch (e: any) {
    console.error("outbound voice session mint failed:", e?.message ?? e);
  }

  const dynamic_variables: Record<string, string> = {
    outbound_purpose: opts.purpose ?? "",
    outbound_contact: opts.contactName ?? "",
    user_id: opts.userId,
    session_token: session.sessionToken,
    conversation_id: session.conversationId,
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

/* ------------------------------------------------------------------------- *
 * Self-healing preflight, retry queue and reschedule flow
 * ------------------------------------------------------------------------- */

export class OutboundNotReadyError extends Error {
  readonly readiness: OutboundReadiness;
  readonly actions: string[];
  constructor(readiness: OutboundReadiness, actions: string[] = []) {
    super(`Outbound calling isn't ready: ${readiness.problems.join(" ")}`);
    this.name = "OutboundNotReadyError";
    this.readiness = readiness;
    this.actions = actions;
  }
}

/** Retry a telephony POST a couple of times when the provider blips. */
async function withTelephonyRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e: any) {
      lastErr = e;
      const msg = String(e?.message ?? e);
      if (i === attempts - 1 || !isTransientTelephonyError(msg)) throw e;
      await sleep(800 * Math.pow(3, i));
    }
  }
  throw lastErr;
}

/**
 * Verify readiness and repair what can be repaired automatically:
 * re-attaching the assigned number to the assigned agent when the platform
 * assignment has drifted (someone re-pointed the number at another agent).
 */
export async function healOutboundReadiness(
  userId: string,
): Promise<{ healed: boolean; actions: string[]; readiness: OutboundReadiness }> {
  const actions: string[] = [];
  let readiness = await checkOutboundReadiness(userId);
  if (readiness.ok) return { healed: false, actions, readiness };

  const repairable =
    readiness.agent_ok &&
    readiness.agent_id &&
    readiness.phone_number_id &&
    readiness.supports_outbound &&
    !readiness.assignment_matches;

  if (repairable) {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/phone-numbers/${encodeURIComponent(readiness.phone_number_id!)}`,
      {
        method: "PATCH",
        headers: { "xi-api-key": apiKey(), "content-type": "application/json" },
        body: JSON.stringify({ agent_id: readiness.agent_id }),
      },
    );
    if (res.ok) {
      actions.push(
        `Re-attached ${readiness.phone_number ?? "the assigned number"} to agent ${readiness.agent_name ?? readiness.agent_id}.`,
      );
      readiness = await checkOutboundReadiness(userId);
    } else {
      actions.push(`Could not re-attach the number automatically [${res.status}].`);
    }
  }

  return { healed: actions.some((a) => a.startsWith("Re-attached")) && readiness.ok, actions, readiness };
}

export type QueuedOutbound = {
  queued: true;
  retry_id: string | null;
  to_number: string;
  scheduled_at: string | null;
  next_attempt_at: string;
  attempts: number;
  reason: string;
  actions: string[];
  diagnosis: OutboundReadiness | null;
};

/** Backoff schedule between retry attempts (minutes). */
const BACKOFF_MIN = [3, 10, 20, 45, 90, 180];
function nextAttemptAt(attempts: number): string {
  const mins = BACKOFF_MIN[Math.min(attempts, BACKOFF_MIN.length - 1)]!;
  return new Date(Date.now() + mins * 60_000).toISOString();
}

type PlaceOpts = Parameters<typeof placeOutboundCall>[0];

/**
 * Place a call, and when preflight/verification fails (or the provider errors),
 * park it on the retry queue instead of losing it. The queue runner re-verifies,
 * repairs the agent/number binding and reschedules the dial automatically.
 */
export async function placeOutboundCallResilient(
  opts: PlaceOpts & { callId?: string | null },
): Promise<OutboundResult | QueuedOutbound> {
  try {
    return await placeOutboundCall(opts);
  } catch (e: any) {
    const to_number = (() => {
      try { return toE164(opts.toNumber); } catch { return String(opts.toNumber); }
    })();
    const diagnosis = e instanceof OutboundNotReadyError ? e.readiness : null;
    const actions = e instanceof OutboundNotReadyError ? e.actions : [];
    const reason = String(e?.message ?? e);
    const next_attempt_at = nextAttemptAt(0);

    let retry_id: string | null = null;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await supabaseAdmin
        .from("outbound_call_retries")
        .insert({
          user_id: opts.userId,
          call_id: opts.callId ?? null,
          to_number,
          contact_name: opts.contactName ?? null,
          purpose: opts.purpose ?? null,
          first_message: opts.firstMessage ?? null,
          documents: (opts.documents ?? []) as unknown as any,
          requested_at: opts.whenIso ?? null,
          attempts: 1,
          next_attempt_at,
          status: "pending",
          last_error: reason,
          last_diagnosis: diagnosis as unknown as any,
        })
        .select("id")
        .single();
      retry_id = data?.id ?? null;
    } catch {
      /* queueing is best-effort; the reason is still returned to the caller */
    }

    return {
      queued: true,
      retry_id,
      to_number,
      scheduled_at: opts.whenIso ?? null,
      next_attempt_at,
      attempts: 1,
      reason,
      actions,
      diagnosis,
    };
  }
}

export type RetryRunResult = {
  processed: number;
  placed: number;
  requeued: number;
  failed: number;
  details: Array<Record<string, unknown>>;
};

/**
 * Work the retry queue: re-verify + repair the agent/number binding, then
 * re-place each due call. A requested time that has already passed is dialed
 * immediately; anything still in the future keeps its original slot.
 */
export async function runOutboundRetryQueue(limit = 25): Promise<RetryRunResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const out: RetryRunResult = { processed: 0, placed: 0, requeued: 0, failed: 0, details: [] };

  const { data: due } = await supabaseAdmin
    .from("outbound_call_retries")
    .select("*")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("next_attempt_at", { ascending: true })
    .limit(limit);

  for (const row of due ?? []) {
    out.processed++;
    const attempts = (row.attempts ?? 0) + 1;
    const heal = await healOutboundReadiness(row.user_id);

    // Requested slot in the past -> dial now; still in the future -> keep it.
    const requestedMs = row.requested_at ? Date.parse(row.requested_at) : NaN;
    const whenIso =
      Number.isFinite(requestedMs) && requestedMs - Date.now() > 60_000
        ? new Date(requestedMs).toISOString()
        : null;

    try {
      if (!heal.readiness.ok) throw new OutboundNotReadyError(heal.readiness, heal.actions);
      const result = await placeOutboundCall({
        toNumber: row.to_number,
        whenIso,
        purpose: row.purpose,
        contactName: row.contact_name,
        userId: row.user_id,
        firstMessage: row.first_message,
        documents: (row.documents as any) ?? [],
      });

      await supabaseAdmin
        .from("outbound_call_retries")
        .update({
          status: "placed",
          attempts,
          resolved_at: new Date().toISOString(),
          last_error: null,
          last_diagnosis: heal.readiness as unknown as any,
        })
        .eq("id", row.id);

      if (row.call_id) {
        await supabaseAdmin
          .from("calls")
          .update({
            status: result.mode === "scheduled" ? "pending" : "completed",
            outbound_mode: result.mode,
            batch_id: result.batch_id ?? null,
            conversation_id: result.conversation_id ?? null,
            scheduled_at: result.scheduled_at,
            placed_at: result.mode === "immediate" ? new Date().toISOString() : null,
            disposition:
              `Placed on retry attempt ${attempts}` +
              (heal.actions.length ? ` — ${heal.actions.join(" ")}` : ""),
          })
          .eq("id", row.call_id);
      }

      out.placed++;
      out.details.push({ id: row.id, to_number: row.to_number, outcome: "placed", attempts, mode: result.mode, actions: heal.actions });
    } catch (e: any) {
      const reason = String(e?.message ?? e);
      const exhausted = attempts >= (row.max_attempts ?? 6);
      await supabaseAdmin
        .from("outbound_call_retries")
        .update({
          attempts,
          status: exhausted ? "failed" : "pending",
          next_attempt_at: exhausted ? row.next_attempt_at : nextAttemptAt(attempts),
          last_error: reason,
          last_diagnosis: (e instanceof OutboundNotReadyError ? e.readiness : heal.readiness) as unknown as any,
          resolved_at: exhausted ? new Date().toISOString() : null,
        })
        .eq("id", row.id);

      if (exhausted && row.call_id) {
        await supabaseAdmin
          .from("calls")
          .update({ status: "cancelled", disposition: `Outbound retries exhausted: ${reason}`.slice(0, 500) })
          .eq("id", row.call_id);
      }

      if (exhausted) out.failed++;
      else out.requeued++;
      out.details.push({ id: row.id, to_number: row.to_number, outcome: exhausted ? "failed" : "requeued", attempts, reason });
    }
  }

  return out;
}

/** Pending/failed retries for a user (voice + UI reads). */
export async function listOutboundRetries(userId: string, includeResolved = false) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let q = supabaseAdmin
    .from("outbound_call_retries")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(25);
  if (!includeResolved) q = q.eq("status", "pending");
  const { data } = await q;
  return data ?? [];
}

/** Stop retrying a queued call. */
export async function cancelOutboundRetry(userId: string, retryId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("outbound_call_retries")
    .update({ status: "cancelled", resolved_at: new Date().toISOString() })
    .eq("id", retryId)
    .eq("user_id", userId)
    .select("id, status")
    .maybeSingle();
  return { cancelled: Boolean(data), retry_id: retryId };
}
