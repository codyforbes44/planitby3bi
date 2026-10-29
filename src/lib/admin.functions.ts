import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function ensureAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export type AdminOverview = {
  users: number;
  subscriptions: Record<string, number>;
  statuses: Record<string, number>;
  trialing_endingsoon: number;
  families: number;
  open_messages: number;
  pending_invites: number;
};

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOverview> => {
    const { data, error } = await context.supabase.rpc("admin_overview");
    if (error) throw new Error(error.message);
    return data as AdminOverview;
  });

export type AdminUserRow = {
  user_id: string; email: string; created_at: string; last_sign_in_at: string | null;
  plan: string | null; status: string | null; trial_ends_at: string | null;
  seat_role: string | null; family_id: string | null; is_admin: boolean;
};

export const listAdminUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ search: z.string().nullable().optional(), limit: z.number().min(1).max(500).default(200) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.rpc("admin_list_users", {
      _limit: data.limit, _search: data.search ?? undefined,
    });
    if (error) throw new Error(error.message);
    return (rows ?? []) as AdminUserRow[];
  });

export const grantAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("admin_grant_role", { _user: data.userId, _role: "admin" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("admin_revoke_role", { _user: data.userId, _role: "admin" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const overrideSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    userId: z.string().uuid(),
    plan: z.enum(["free", "pro", "family"]),
    status: z.enum(["trialing", "active", "past_due", "canceled", "expired"]),
    trialEndsAt: z.string().nullable(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await (context.supabase.rpc as any)("admin_override_subscription", {
      _user: data.userId, _plan: data.plan, _status: data.status, _trial_ends_at: data.trialEndsAt,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const endUserTrial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("admin_end_trial", { _user: data.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type AdminFamilyRow = {
  family_id: string; name: string; owner_id: string; owner_email: string | null;
  seat_limit: number; seats_used: number; created_at: string;
};

export const listAdminFamilies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("admin_list_families");
    if (error) throw new Error(error.message);
    return (data ?? []) as AdminFamilyRow[];
  });

export type AdminMessageRow = {
  id: string; name: string; email: string; subject: string | null;
  body: string; created_at: string; resolved_at: string | null;
};

export const listAdminMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ onlyOpen: z.boolean().default(true) }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.rpc("admin_list_messages", { _only_open: data.onlyOpen });
    if (error) throw new Error(error.message);
    return (rows ?? []) as AdminMessageRow[];
  });

export const resolveMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), resolved: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("admin_resolve_message", { _id: data.id, _resolved: data.resolved });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type AdminAuditRow = {
  id: string; actor: string | null; actor_email: string | null; action: string;
  target_user: string | null; target_email: string | null;
  details: Record<string, string | number | boolean | null>; created_at: string;
};

export const listAdminAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("admin_list_audit", { _limit: 200 });
    if (error) throw new Error(error.message);
    return (data ?? []) as AdminAuditRow[];
  });

export const checkIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<boolean> => {
    const { data, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "admin",
    });
    if (error) return false;
    return !!data;
  });

export type VoiceToolCallRow = {
  id: string;
  created_at: string;
  user_id: string | null;
  actor_email: string | null;
  tool: string;
  conversation_id: string | null;
  ok: boolean;
  error_code: string | null;
  error_message: string | null;
  latency_ms: number | null;
  args: Record<string, any>;
};

export const listVoiceCalls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      limit: z.number().min(1).max(1000).default(200),
      tool: z.string().nullable().optional(),
      onlyErrors: z.boolean().default(false),
    }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await (context.supabase.rpc as any)("admin_list_voice_calls", {
      _limit: data.limit,
      _tool: data.tool ?? null,
      _only_errors: data.onlyErrors,
    });
    if (error) throw new Error(error.message);
    return (rows ?? []) as VoiceToolCallRow[];
  });
/* ------------------------------------------------------------------ *
 * Per-user ElevenLabs agent assignment (scalability)
 * ------------------------------------------------------------------ */

export type AgentAssignmentRow = {
  user_id: string;
  email: string;
  plan: string | null;
  status: string | null;
  agent_id: string | null;
  phone_number_id: string | null;
  /** Outbound number the assistant calls from, in E.164. */
  phone_number: string | null;
  /** Per-user assistant display name + mailbox (no shared persona). */
  persona_name: string | null;
  persona_email: string | null;
  label: string | null;
  notes: string | null;
  active: boolean;
  assigned_by_email: string | null;
  updated_at: string | null;
};

export const listAgentAssignments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        search: z.string().nullable().optional(),
        limit: z.number().min(1).max(1000).default(200),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await (context.supabase.rpc as any)("admin_list_agent_assignments", {
      _limit: data.limit,
      _search: data.search ?? null,
    });
    if (error) throw new Error(error.message);
    return (rows ?? []) as AgentAssignmentRow[];
  });

export const setAgentAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        agentId: z.string().trim().min(6),
        phoneNumberId: z.string().trim().nullable().optional(),
        phoneNumber: z.string().trim().max(40).nullable().optional(),
        personaName: z.string().trim().max(80).nullable().optional(),
        personaEmail: z.string().trim().max(160).nullable().optional(),
        label: z.string().trim().max(80).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
        active: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase.rpc as any)("admin_set_agent_assignment", {
      _user: data.userId,
      _agent_id: data.agentId,
      _phone_number_id: data.phoneNumberId ?? null,
      _phone_number: data.phoneNumber ?? null,
      _persona_name: data.personaName ?? null,
      _persona_email: data.personaEmail ?? null,
      _label: data.label ?? null,
      _notes: data.notes ?? null,
      _active: data.active,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const clearAgentAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase.rpc as any)("admin_clear_agent_assignment", {
      _user: data.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Live check that a user's agent + number can actually place outbound calls. */
export const verifyOutboundReadiness = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { checkOutboundReadiness } = await import("@/lib/outbound-calls.server");
    return await checkOutboundReadiness(data.userId);
  });

/**
 * Push the canonical tool catalog + prompt to every agent (default plus each
 * assigned one) so a newly assigned agent is immediately fully capable.
 */
export const syncAssignedAgents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const token = process.env["AGENT_SYNC_ADMIN_TOKEN"];
    if (!token) throw new Error("AGENT_SYNC_ADMIN_TOKEN is not configured");
    const { publicBaseUrl } = await import("@/lib/agent-config");
    const res = await fetch(`${publicBaseUrl()}/api/public/agent-sync`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    const body = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      throw new Error(`Agent sync failed [${res.status}]: ${JSON.stringify(body).slice(0, 400)}`);
    }
    return {
      ok: true as const,
      agents: (body.agents ?? []) as Array<{ agent_id: string; ok: boolean; status: number }>,
      tools: Array.isArray(body.tool_upsert) ? body.tool_upsert.length : 0,
    };
  });

/** Most recent stored parity report (tool + knowledge drift vs the baseline agent). */
export const getAgentParity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("agent_parity_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data ?? null) as AgentParityReportRow | null;
  });

/** Run a parity check right now (also alerts on Slack when drift is found). */
export const checkAgentParity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { runParityCheck } = await import("@/lib/agent-parity.server");
    return await runParityCheck();
  });

/**
 * Run the nightly validation now: check parity, re-sync every agent back to
 * the baseline when drift is found, then re-check and log to the audit trail.
 */
export const validateAgentParityNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { runNightlyParityValidation } = await import("@/lib/agent-parity.server");
    const r = await runNightlyParityValidation();
    return {
      drifted_before: r.drifted_before,
      resynced: r.healed,
      sync_ok: r.sync_ok,
      sync_error: r.sync_error ?? null,
      drifted_after: r.drifted_after,
    };
  });

export type AgentParityAgent = {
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

export type AgentParityReportRow = {
  id: string;
  created_at: string;
  baseline_agent_id: string;
  baseline_label: string | null;
  baseline_tool_count: number;
  baseline_kb_count: number;
  drifted: boolean;
  agents: AgentParityAgent[];
  alerted_at: string | null;
  alert_error: string | null;
};
