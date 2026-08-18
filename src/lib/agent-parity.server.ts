/**
 * Parity drift monitor.
 *
 * Every configured ElevenLabs agent (assigned agents + profile agents such as
 * "Nova") must carry the same webhook tool catalog and knowledge-base
 * documents as the baseline agent (the admin's primary agent — "Jessica").
 * This module compares them, stores a report and alerts on drift so a silent
 * capability regression can't go unnoticed.
 *
 * Server-only: uses the ElevenLabs API key and the service-role client.
 */
import { agentId } from "@/lib/agent-config";

type ElRes = { ok: boolean; status: number; body: any };

async function el(apiKey: string, path: string): Promise<ElRes> {
  const res = await fetch(`https://api.elevenlabs.io${path}`, {
    headers: { "xi-api-key": apiKey, "content-type": "application/json" },
  });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

type Snapshot = {
  agentId: string;
  ok: boolean;
  name: string | null;
  toolIds: string[];
  kbIds: string[];
  kbNames: string[];
  promptChars: number;
  error?: string;
};

async function snapshot(apiKey: string, id: string): Promise<Snapshot> {
  const res = await el(apiKey, `/v1/convai/agents/${id}`);
  if (!res.ok) {
    return {
      agentId: id,
      ok: false,
      name: null,
      toolIds: [],
      kbIds: [],
      kbNames: [],
      promptChars: 0,
      error: `ElevenLabs ${res.status}: ${JSON.stringify(res.body).slice(0, 200)}`,
    };
  }
  const prompt = res.body?.conversation_config?.agent?.prompt ?? {};
  const kb: any[] = Array.isArray(prompt.knowledge_base) ? prompt.knowledge_base : [];
  return {
    agentId: id,
    ok: true,
    name: res.body?.name ?? null,
    toolIds: Array.isArray(prompt.tool_ids) ? prompt.tool_ids.map(String) : [],
    kbIds: kb.map((d) => String(d?.id ?? d?.documentation_id ?? "")).filter(Boolean),
    kbNames: kb.map((d) => String(d?.name ?? d?.id ?? "")).filter(Boolean),
    promptChars: typeof prompt.prompt === "string" ? prompt.prompt.length : 0,
  };
}

export type ParityAgent = {
  agent_id: string;
  name: string | null;
  ok: boolean;
  is_baseline: boolean;
  tool_count: number;
  kb_count: number;
  prompt_chars: number;
  missing_tool_ids: string[];
  missing_kb: string[];
  drifted: boolean;
  error?: string;
};

export type ParityReport = {
  baseline_agent_id: string;
  baseline_label: string | null;
  baseline_tool_count: number;
  baseline_kb_count: number;
  drifted: boolean;
  agents: ParityAgent[];
  alerted: boolean;
  alert_error?: string | null;
};

/** Human-readable one-liner used for the drift alert. */
function alertText(report: ParityReport): string {
  const bad = report.agents.filter((a) => a.drifted);
  const lines = bad.map((a) => {
    const bits: string[] = [];
    if (!a.ok) bits.push(a.error ?? "unreachable");
    if (a.missing_tool_ids.length) bits.push(`${a.missing_tool_ids.length} tool(s) missing`);
    if (a.missing_kb.length) bits.push(`knowledge missing: ${a.missing_kb.slice(0, 5).join(", ")}`);
    return `• ${a.name ?? a.agent_id} (${a.agent_id}): ${bits.join("; ") || "behind baseline"}`;
  });
  return [
    `:rotating_light: Agent parity drift detected against baseline ${report.baseline_label ?? report.baseline_agent_id} (${report.baseline_tool_count} tools, ${report.baseline_kb_count} knowledge docs):`,
    ...lines,
    "Run Admin → Agents → Sync all agents to restore parity.",
  ].join("\n");
}

/**
 * Compare every configured agent against the baseline, persist the report and
 * alert (Slack) when any agent has fewer tools or knowledge documents.
 */
export async function runParityCheck(options?: { alert?: boolean }): Promise<ParityReport> {
  const apiKey = process.env["ELEVENLABS_API_KEY"];
  if (!apiKey) throw new Error("ElevenLabs is not connected to this project");

  const { syncTargetAgentIds } = await import("@/lib/agent-assignments.server");
  const baselineId = agentId();
  const ids = Array.from(new Set([baselineId, ...(await syncTargetAgentIds())]));

  const snaps: Snapshot[] = [];
  for (const id of ids) snaps.push(await snapshot(apiKey, id));
  const baseline = snaps.find((s) => s.agentId === baselineId)!;
  const baseTools = new Set(baseline.toolIds);
  const baseKb = new Map(baseline.kbIds.map((id, i) => [id, baseline.kbNames[i] ?? id]));

  const agents: ParityAgent[] = snaps.map((s) => {
    const isBaseline = s.agentId === baselineId;
    const have = new Set(s.toolIds);
    const haveKb = new Set(s.kbIds);
    const missingTools = isBaseline ? [] : [...baseTools].filter((t) => !have.has(t));
    const missingKb = isBaseline
      ? []
      : [...baseKb.entries()].filter(([id]) => !haveKb.has(id)).map(([, name]) => name);
    return {
      agent_id: s.agentId,
      name: s.name,
      ok: s.ok,
      is_baseline: isBaseline,
      tool_count: s.toolIds.length,
      kb_count: s.kbIds.length,
      prompt_chars: s.promptChars,
      missing_tool_ids: missingTools,
      missing_kb: missingKb,
      drifted: !s.ok || missingTools.length > 0 || missingKb.length > 0,
      ...(s.error ? { error: s.error } : {}),
    };
  });

  const report: ParityReport = {
    baseline_agent_id: baselineId,
    baseline_label: baseline.name ?? null,
    baseline_tool_count: baseline.toolIds.length,
    baseline_kb_count: baseline.kbIds.length,
    drifted: agents.some((a) => a.drifted),
    agents,
    alerted: false,
    alert_error: null,
  };

  // Alert (best-effort) only when something actually regressed.
  let alertedAt: string | null = null;
  if (report.drifted && options?.alert !== false) {
    try {
      const { postMessage, planitChannelId } = await import("@/lib/slack.server");
      const channel = await planitChannelId();
      if (channel) {
        await postMessage({ channel, text: alertText(report) });
        report.alerted = true;
        alertedAt = new Date().toISOString();
      } else {
        report.alert_error = "no Slack channel available for alerts";
      }
    } catch (e) {
      report.alert_error = e instanceof Error ? e.message : String(e);
    }
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("agent_parity_reports").insert({
      baseline_agent_id: report.baseline_agent_id,
      baseline_label: report.baseline_label,
      baseline_tool_count: report.baseline_tool_count,
      baseline_kb_count: report.baseline_kb_count,
      drifted: report.drifted,
      agents: JSON.parse(JSON.stringify(report.agents)),
      alerted_at: alertedAt,
      alert_error: report.alert_error,
    });
  } catch (e) {
    console.error("parity report insert failed", e instanceof Error ? e.message : e);
  }

  return report;
}

export type NightlyValidation = {
  ran_at: string;
  drifted_before: boolean;
  healed: boolean;
  sync_ok: boolean;
  sync_error?: string | null;
  drifted_after: boolean;
  before: ParityReport;
  after?: ParityReport;
};

/**
 * Nightly validation job: check parity, re-sync every agent (Nova, profile
 * agents, assigned agents) back to the baseline when anything drifted, then
 * re-check and record the outcome to the admin audit log.
 */
export async function runNightlyParityValidation(): Promise<NightlyValidation> {
  const ranAt = new Date().toISOString();
  // First pass: don't alert yet — healing may fix it silently.
  const before = await runParityCheck({ alert: false });

  let healed = false;
  let syncOk = false;
  let syncError: string | null = null;
  let after: ParityReport | undefined;

  if (before.drifted) {
    healed = true;
    try {
      const token = process.env["AGENT_SYNC_ADMIN_TOKEN"];
      if (!token) throw new Error("AGENT_SYNC_ADMIN_TOKEN not set");
      const { publicBaseUrl } = await import("@/lib/agent-config");
      const res = await fetch(`${publicBaseUrl()}/api/public/agent-sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      syncOk = res.ok;
      if (!res.ok) syncError = `agent-sync ${res.status}: ${(await res.text()).slice(0, 200)}`;
    } catch (e) {
      syncError = e instanceof Error ? e.message : String(e);
    }
    // Second pass: alert only if the re-sync failed to restore parity.
    after = await runParityCheck();
  }

  const result: NightlyValidation = {
    ran_at: ranAt,
    drifted_before: before.drifted,
    healed,
    sync_ok: syncOk,
    sync_error: syncError,
    drifted_after: after ? after.drifted : false,
    before,
    ...(after ? { after } : {}),
  };

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("admin_audit_log").insert({
      actor: null,
      action: "agent_parity_nightly",
      target_user: null,
      details: {
        ran_at: ranAt,
        baseline_agent_id: before.baseline_agent_id,
        baseline_label: before.baseline_label,
        baseline_tool_count: before.baseline_tool_count,
        baseline_kb_count: before.baseline_kb_count,
        drifted_before: before.drifted,
        resynced: healed,
        sync_ok: syncOk,
        sync_error: syncError,
        drifted_after: result.drifted_after,
        agents: (after ?? before).agents.map((a) => ({
          agent_id: a.agent_id,
          name: a.name,
          tool_count: a.tool_count,
          kb_count: a.kb_count,
          drifted: a.drifted,
          missing_tools: a.missing_tool_ids.length,
          missing_kb: a.missing_kb.length,
        })),
      },
    } as never);
  } catch (e) {
    console.error("nightly parity audit insert failed", e instanceof Error ? e.message : e);
  }

  return result;
}