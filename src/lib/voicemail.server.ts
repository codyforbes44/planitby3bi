/**
 * Voicemail + callback loop for outbound agent calls.
 *
 *  1. `ensureVoicemailDetection` turns on the ElevenLabs system tool
 *     `voicemail_detection` for an agent, with the message the agent should
 *     leave when an answering machine picks up.
 *  2. `pollCallOutcomes` reads finished conversations, stores the transcript
 *     (and the voicemail portion separately) on the call record, and queues a
 *     callback when the item is still unresolved.
 */
import { placeOutboundCallResilient, toE164 } from "./outbound-calls.server";
import { resolveAgentForUser } from "./agent-assignments.server";
import { resolveAgentIdentity } from "./agent-identity.server";

function apiKey(): string {
  const key = process.env["ELEVENLABS_API_KEY"];
  if (!key) throw new Error("ELEVENLABS_API_KEY is not configured");
  return key;
}

async function elGet(path: string) {
  const res = await fetch(`https://api.elevenlabs.io${path}`, { headers: { "xi-api-key": apiKey() } });
  const text = await res.text();
  let body: any = text;
  try { body = JSON.parse(text); } catch { /* keep text */ }
  return { ok: res.ok, status: res.status, body };
}

/** Default script the agent reads to an answering machine. */
export function voicemailScript(opts: { personaName?: string | null; personaPhone?: string | null; purpose?: string | null; onBehalfOf?: string | null }) {
  const who = opts.personaName?.trim() || "the plan.It assistant";
  const back = opts.personaPhone?.trim();
  const why = opts.purpose?.trim();
  const behalf = opts.onBehalfOf?.trim();
  return [
    `Hi, this is ${who}, an assistant calling${behalf ? ` on behalf of ${behalf}` : ""}${why ? ` about ${why}` : ""}.`,
    "I'm sorry I missed you.",
    back ? `Please call back at ${back}, or I'll try you again shortly.` : "I'll try you again shortly.",
    "Thank you.",
  ].join(" ");
}

/**
 * Enable voicemail detection on the agent so an unanswered call leaves a
 * message instead of hanging up. Idempotent: safe to call before every dial.
 */
export async function ensureVoicemailDetection(
  agentId: string,
  voicemailMessage: string,
): Promise<{ configured: boolean; changed: boolean; status: number; error?: string }> {
  const current = await elGet(`/v1/convai/agents/${encodeURIComponent(agentId)}`);
  if (!current.ok) return { configured: false, changed: false, status: current.status, error: `Agent lookup failed [${current.status}]` };

  const tools = current.body?.conversation_config?.agent?.prompt?.built_in_tools ?? {};
  const existing = tools?.voicemail_detection;
  const existingMessage = existing?.params?.voicemail_message ?? null;
  if (existing && existingMessage === voicemailMessage) {
    return { configured: true, changed: false, status: 200 };
  }

  const res = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(agentId)}`, {
    method: "PATCH",
    headers: { "xi-api-key": apiKey(), "content-type": "application/json" },
    body: JSON.stringify({
      conversation_config: {
        agent: {
          prompt: {
            built_in_tools: {
              ...tools,
              voicemail_detection: {
                type: "system",
                name: "voicemail_detection",
                description: "",
                params: { system_tool_type: "voicemail_detection", voicemail_message: voicemailMessage },
              },
            },
          },
        },
      },
    }),
  });
  const text = await res.text();
  return {
    configured: res.ok,
    changed: res.ok,
    status: res.status,
    ...(res.ok ? {} : { error: `Voicemail config failed [${res.status}]: ${text.slice(0, 300)}` }),
  };
}

/** Turn on voicemail detection for the agent assigned to this user. */
export async function ensureVoicemailForUser(userId: string, purpose?: string | null) {
  const resolved = await resolveAgentForUser(userId);
  if (!resolved.agentId) return { configured: false, changed: false, status: 0, error: "No agent assigned" };
  const identity = await resolveAgentIdentity(userId);
  const message = voicemailScript({
    personaName: identity.name,
    personaPhone: identity.phoneDisplay || identity.phone,
    purpose,
  });
  return ensureVoicemailDetection(resolved.agentId, message);
}

type Transcript = Array<{ role?: string; message?: string | null; tool_calls?: any[]; time_in_call_secs?: number }>;

function renderTranscript(t: Transcript): string {
  return t
    .filter((x) => (x.message ?? "").trim())
    .map((x) => `${x.role === "agent" ? "Agent" : "Caller"}: ${String(x.message).trim()}`)
    .join("\n");
}

function detectVoicemail(conv: any): { voicemail: boolean; message: string | null } {
  const transcript: Transcript = Array.isArray(conv?.transcript) ? conv.transcript : [];
  const toolHit = transcript.find((turn) =>
    (turn.tool_calls ?? []).some((c: any) =>
      /voicemail/i.test(String(c?.tool_name ?? c?.name ?? c?.request_id ?? "")),
    ),
  );
  const reason = String(conv?.metadata?.termination_reason ?? "");
  const flagged = Boolean(toolHit) || /voicemail|answering machine/i.test(reason);
  if (!flagged) return { voicemail: false, message: null };

  // The voicemail message is what the agent said from the detection turn onward.
  const idx = toolHit ? transcript.indexOf(toolHit) : 0;
  const spoken = transcript
    .slice(idx)
    .filter((x) => x.role === "agent" && (x.message ?? "").trim())
    .map((x) => String(x.message).trim())
    .join(" ");
  return { voicemail: true, message: spoken || null };
}

/** Heuristic: did the conversation actually settle the item? */
function looksResolved(conv: any, voicemail: boolean): boolean {
  if (voicemail) return false;
  const success = conv?.analysis?.call_successful;
  if (success === "success") return true;
  if (success === "failure") return false;
  const turns = Array.isArray(conv?.transcript) ? conv.transcript.length : 0;
  const secs = Number(conv?.metadata?.call_duration_secs ?? 0);
  // A real two-way conversation of some length; short/no-answer calls are unresolved.
  return turns >= 6 && secs >= 45;
}

const CALLBACK_DELAY_MIN = [45, 180, 1440];

export type OutcomeRunResult = {
  processed: number;
  transcribed: number;
  voicemails: number;
  callbacks: number;
  resolved: number;
  details: Array<Record<string, unknown>>;
};

/**
 * Poll ElevenLabs for finished agent calls, persist transcripts (voicemail
 * text stored separately) and schedule a callback for anything unresolved.
 */
export async function pollCallOutcomes(limit = 25): Promise<OutcomeRunResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const out: OutcomeRunResult = { processed: 0, transcribed: 0, voicemails: 0, callbacks: 0, resolved: 0, details: [] };

  const { data: rows } = await supabaseAdmin
    .from("calls")
    .select("*")
    .eq("is_agent_call", true)
    .eq("resolved", false)
    .or("conversation_id.not.is.null,batch_id.not.is.null")
    .order("updated_at", { ascending: true })
    .limit(limit);

  for (const call of rows ?? []) {
    out.processed++;
    let conversationId = call.conversation_id as string | null;

    // Scheduled (batch) calls only learn their conversation id once dialed.
    if (!conversationId && call.batch_id) {
      const batch = await elGet(`/v1/convai/batch-calling/${encodeURIComponent(call.batch_id)}`);
      const recipients: any[] = batch.ok ? (batch.body?.recipients ?? []) : [];
      conversationId = recipients.find((r) => r?.conversation_id)?.conversation_id ?? null;
      if (!conversationId) {
        await supabaseAdmin.from("calls").update({ outcome_checked_at: new Date().toISOString() }).eq("id", call.id);
        out.details.push({ id: call.id, outcome: "waiting_for_dial" });
        continue;
      }
      await supabaseAdmin.from("calls").update({ conversation_id: conversationId }).eq("id", call.id);
    }
    if (!conversationId) continue;

    const conv = await elGet(`/v1/convai/conversations/${encodeURIComponent(conversationId)}`);
    if (!conv.ok) {
      await supabaseAdmin.from("calls").update({ outcome_checked_at: new Date().toISOString() }).eq("id", call.id);
      out.details.push({ id: call.id, outcome: `lookup_failed_${conv.status}` });
      continue;
    }
    const status = String(conv.body?.status ?? "");
    if (status && !/done|completed|failed|processing/i.test(status)) {
      await supabaseAdmin.from("calls").update({ outcome_checked_at: new Date().toISOString() }).eq("id", call.id);
      out.details.push({ id: call.id, outcome: `in_progress_${status}` });
      continue;
    }

    const transcriptArr: Transcript = Array.isArray(conv.body?.transcript) ? conv.body.transcript : [];
    const transcript = renderTranscript(transcriptArr);
    const vm = detectVoicemail(conv.body);
    const resolved = looksResolved(conv.body, vm.voicemail);
    const summary = conv.body?.analysis?.transcript_summary ?? null;
    const outcome = vm.voicemail
      ? "voicemail_left"
      : resolved
        ? "completed"
        : transcriptArr.length
          ? "unresolved"
          : "no_answer";

    type CallUpdate = Record<string, any>;
    const update: CallUpdate = {
      transcript: transcript || null,
      voicemail_left: vm.voicemail || call.voicemail_left,
      voicemail_transcript: vm.message ?? call.voicemail_transcript ?? null,
      call_outcome: outcome,
      resolved,
      outcome_checked_at: new Date().toISOString(),
      status: resolved ? "completed" : vm.voicemail ? "voicemail" : outcome === "no_answer" ? "no_answer" : "follow_up",
      disposition: [summary, vm.voicemail ? "Voicemail left." : null].filter(Boolean).join(" ").slice(0, 500) || call.disposition,
    };
    if (transcript) out.transcribed++;
    if (vm.voicemail) out.voicemails++;
    if (resolved) out.resolved++;

    // Unresolved -> queue a callback (respecting the attempt ceiling).
    let callbackAt: string | null = null;
    if (!resolved && call.phone) {
      const attempts = Number(call.callback_attempts ?? 0);
      const max = Number(call.max_callback_attempts ?? 3);
      if (attempts < max) {
        const mins = CALLBACK_DELAY_MIN[Math.min(attempts, CALLBACK_DELAY_MIN.length - 1)]!;
        callbackAt = new Date(Date.now() + mins * 60_000).toISOString();
        update.callback_at = callbackAt;
        update.callback_attempts = attempts + 1;
        update.follow_up_at = callbackAt;
      } else {
        update.callback_at = null;
        update.disposition = `${String(update.disposition ?? "")} Callback attempts exhausted (${max}).`.trim().slice(0, 500);
      }
    }

    await supabaseAdmin.from("calls").update(update as never).eq("id", call.id);
    out.details.push({ id: call.id, contact: call.contact_name, outcome, voicemail: vm.voicemail, callback_at: callbackAt });
  }

  return out;
}

/** Dial the callbacks that have come due for unresolved calls. */
export async function runCallbackQueue(limit = 25) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const placed: Array<Record<string, unknown>> = [];

  const { data: due } = await supabaseAdmin
    .from("calls")
    .select("*")
    .eq("is_agent_call", true)
    .eq("resolved", false)
    .not("callback_at", "is", null)
    .lte("callback_at", new Date().toISOString())
    .limit(limit);

  for (const call of due ?? []) {
    if (!call.phone) continue;
    try {
      await ensureVoicemailForUser(call.user_id, call.purpose);
      const result = await placeOutboundCallResilient({
        toNumber: toE164(call.phone),
        whenIso: null,
        purpose: `${call.purpose ?? "Follow-up"} (callback — previous attempt unresolved${call.voicemail_left ? "; voicemail was left" : ""})`,
        contactName: call.contact_name,
        userId: call.user_id,
        callId: call.id,
      });
      const queued = (result as any)?.queued === true;
      await supabaseAdmin
        .from("calls")
        .update({
          callback_at: null,
          status: queued ? "pending" : "pending",
          conversation_id: (result as any)?.conversation_id ?? null,
          batch_id: (result as any)?.batch_id ?? null,
          placed_at: queued ? null : new Date().toISOString(),
          outcome_checked_at: null,
          call_outcome: queued ? "callback_queued" : "callback_placed",
          disposition: `Callback attempt ${call.callback_attempts ?? 1}${queued ? " queued (line not ready)" : " placed"}`,
        })
        .eq("id", call.id);
      placed.push({ id: call.id, queued });
    } catch (e: any) {
      await supabaseAdmin
        .from("calls")
        .update({
          callback_at: null,
          call_outcome: "callback_failed",
          disposition: `Callback failed: ${String(e?.message ?? e)}`.slice(0, 500),
        })
        .eq("id", call.id);
      placed.push({ id: call.id, error: String(e?.message ?? e) });
    }
  }

  return { processed: (due ?? []).length, placed };
}
