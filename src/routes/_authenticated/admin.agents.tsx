import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listAgentAssignments, setAgentAssignment, clearAgentAssignment, syncAssignedAgents,
  verifyOutboundReadiness, getAgentParity, checkAgentParity, validateAgentParityNow,
  type AgentAssignmentRow,
} from "@/lib/admin.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import { format } from "date-fns";
import { appMeta } from "@/lib/seo";
import { ADMIN_AGENT_ID as AGENT_ID, ADMIN_AGENT_PHONE_NUMBER_ID as AGENT_PHONE_NUMBER_ID } from "@/lib/agent-config";
import { Bot, RefreshCw, Trash2, PhoneOutgoing, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/agents")({
  head: () => appMeta("Voice agents"),
  component: AgentsPage,
});

type Draft = {
  agentId: string;
  phoneNumberId: string;
  phoneNumber: string;
  personaName: string;
  personaEmail: string;
  label: string;
  notes: string;
  active: boolean;
};

function AgentsPage() {
  const list = useServerFn(listAgentAssignments);
  const save = useServerFn(setAgentAssignment);
  const clear = useServerFn(clearAgentAssignment);
  const sync = useServerFn(syncAssignedAgents);
  const verify = useServerFn(verifyOutboundReadiness);
  const parityFn = useServerFn(getAgentParity);
  const runParity = useServerFn(checkAgentParity);
  const runValidate = useServerFn(validateAgentParityNow);

  const [search, setSearch] = useState("");
  const [onlyAssigned, setOnlyAssigned] = useState(false);
  const [editing, setEditing] = useState<AgentAssignmentRow | null>(null);
  const [draft, setDraft] = useState<Draft>({
    agentId: "",
    phoneNumberId: "",
    phoneNumber: "",
    personaName: "",
    personaEmail: "",
    label: "",
    notes: "",
    active: true,
  });

  const { data: rows = [], isLoading, refetch } = useQuery({
    queryKey: ["agent-assignments"],
    queryFn: () => list({ data: { limit: 500 } }),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyAssigned && !r.agent_id) return false;
      if (!q) return true;
      return `${r.email} ${r.agent_id ?? ""} ${r.label ?? ""} ${r.plan ?? ""}`.toLowerCase().includes(q);
    });
  }, [rows, search, onlyAssigned]);

  const assignedCount = rows.filter((r) => r.agent_id && r.active).length;
  const distinctAgents = new Set(rows.filter((r) => r.agent_id && r.active).map((r) => r.agent_id!)).size;

  const saveMut = useMutation({
    mutationFn: (input: { userId: string } & Draft) =>
      save({
        data: {
          userId: input.userId,
          agentId: input.agentId.trim(),
          phoneNumberId: input.phoneNumberId.trim() || null,
          phoneNumber: input.phoneNumber.trim() || null,
          personaName: input.personaName.trim() || null,
          personaEmail: input.personaEmail.trim() || null,
          label: input.label.trim() || null,
          notes: input.notes.trim() || null,
          active: input.active,
        },
      }),
    onSuccess: () => {
      toast.success("Agent assigned");
      setEditing(null);
      refetch();
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not save assignment"),
  });

  const clearMut = useMutation({
    mutationFn: (userId: string) => clear({ data: { userId } }),
    onSuccess: () => { toast.success("Assignment removed"); setEditing(null); refetch(); },
    onError: (e: any) => toast.error(e?.message ?? "Could not remove assignment"),
  });

  const syncMut = useMutation({
    mutationFn: () => sync({ data: undefined as never }),
    onSuccess: (r: any) => {
      const okCount = (r?.agents ?? []).filter((a: any) => a.ok).length;
      toast.success(`Synced ${r?.tools ?? 0} tools to ${okCount} agent${okCount === 1 ? "" : "s"}`);
    },
    onError: (e: any) => toast.error(e?.message ?? "Sync failed"),
  });

  const verifyMut = useMutation({
    mutationFn: (userId: string) => verify({ data: { userId } }),
    onError: (e: any) => toast.error(e?.message ?? "Verification failed"),
  });

  const { data: parity, refetch: refetchParity } = useQuery({
    queryKey: ["agent-parity"],
    queryFn: () => parityFn({ data: undefined as never }),
    refetchInterval: 5 * 60 * 1000,
  });

  const parityMut = useMutation({
    mutationFn: () => runParity({ data: undefined as never }),
    onSuccess: (r: any) => {
      refetchParity();
      if (r?.drifted) toast.error("Parity drift detected — see the monitor below");
      else toast.success("All agents match the baseline");
    },
    onError: (e: any) => toast.error(e?.message ?? "Parity check failed"),
  });

  const validateMut = useMutation({
    mutationFn: () => runValidate({ data: undefined as never }),
    onSuccess: (r: any) => {
      refetchParity();
      if (!r?.drifted_before) toast.success("Validated — all agents already match the baseline");
      else if (r?.drifted_after) toast.error(r?.sync_error ?? "Re-sync ran but drift remains");
      else toast.success("Drift found and repaired — agents re-synced to the baseline");
    },
    onError: (e: any) => toast.error(e?.message ?? "Validation failed"),
  });

  function openEditor(row: AgentAssignmentRow) {
    setEditing(row);
    verifyMut.reset();
    setDraft({
      agentId: row.agent_id ?? "",
      phoneNumberId: row.phone_number_id ?? "",
      phoneNumber: row.phone_number ?? "",
      personaName: row.persona_name ?? "",
      personaEmail: row.persona_email ?? "",
      label: row.label ?? "",
      notes: row.notes ?? "",
      active: row.agent_id ? row.active : true,
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-3 text-sm">
        <div className="flex items-center gap-2 font-medium">
          <Bot className="h-4 w-4" /> Agent assignment
        </div>
        <p className="mt-1 text-muted-foreground">
          Give a subscribed user their own ElevenLabs agent to spread voice load. Users without an
          assignment use the default platform agent.
        </p>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Default agent</dt>
            <dd className="truncate font-mono text-xs">{AGENT_ID}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Default phone number ID</dt>
            <dd className="truncate font-mono text-xs">{AGENT_PHONE_NUMBER_ID}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Assigned</dt>
            <dd>{assignedCount} user{assignedCount === 1 ? "" : "s"} · {distinctAgents} custom agent{distinctAgents === 1 ? "" : "s"}</dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by email, agent, or label…"
          className="w-full sm:max-w-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={onlyAssigned} onCheckedChange={setOnlyAssigned} />
          Only assigned
        </label>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()}>Refresh</Button>
          <Button size="sm" onClick={() => syncMut.mutate()} disabled={syncMut.isPending}>
            <RefreshCw className={syncMut.isPending ? "mr-1.5 h-4 w-4 animate-spin" : "mr-1.5 h-4 w-4"} />
            Sync all agents
          </Button>
        </div>
      </div>

      {/* Parity drift monitor: every agent must match the baseline agent's
          tool catalog and knowledge-base documents. */}
      <div
        className={
          parity?.drifted
            ? "rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm"
            : "rounded-lg border bg-card p-3 text-sm"
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {parity?.drifted ? (
            <AlertTriangle className="h-4 w-4 text-destructive" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          )}
          <span className="font-medium">Parity monitor</span>
          {parity ? (
            <Badge variant={parity.drifted ? "destructive" : "secondary"}>
              {parity.drifted ? "drift detected" : "in parity"}
            </Badge>
          ) : (
            <Badge variant="outline">no checks yet</Badge>
          )}
          {parity && (
            <span className="text-xs text-muted-foreground">
              checked {format(new Date(parity.created_at), "MMM d, h:mm a")}
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => parityMut.mutate()}
            disabled={parityMut.isPending}
          >
            <RefreshCw className={parityMut.isPending ? "mr-1.5 h-4 w-4 animate-spin" : "mr-1.5 h-4 w-4"} />
            Check parity
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Parity is checked every 6 hours; a nightly validation job re-syncs any drifted agent
          automatically at 3:15 AM Central and records the result to the admin audit log. Baseline{" "}
          <span className="font-mono">{parity?.baseline_label ?? parity?.baseline_agent_id ?? AGENT_ID}</span>
          {parity ? ` — ${parity.baseline_tool_count} tools · ${parity.baseline_kb_count} knowledge docs` : ""}.
          Alerts post to Slack when any agent falls behind.
        </p>
        <Button
          size="sm"
          variant="secondary"
          className="mt-2 w-full sm:w-auto"
          onClick={() => validateMut.mutate()}
          disabled={validateMut.isPending}
        >
          <ShieldCheck className={validateMut.isPending ? "mr-1.5 h-4 w-4 animate-pulse" : "mr-1.5 h-4 w-4"} />
          {validateMut.isPending ? "Validating & repairing…" : "Validate & repair now"}
        </Button>
        {parity?.agents?.length ? (
          <ul className="mt-3 space-y-2">
            {parity.agents.map((a) => (
              <li key={a.agent_id} className="rounded-lg border border-border bg-background/60 p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{a.name ?? a.agent_id}</span>
                  {a.is_baseline && <Badge variant="outline">baseline</Badge>}
                  <Badge variant={a.drifted ? "destructive" : "secondary"}>
                    {a.drifted ? "behind" : "matched"}
                  </Badge>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {a.tool_count} tools · {a.kb_count} docs · {a.prompt_chars.toLocaleString()} prompt chars
                  </span>
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{a.agent_id}</div>
                {a.error && <p className="mt-1 text-xs text-destructive">{a.error}</p>}
                {a.missing_tool_ids.length > 0 && (
                  <p className="mt-1 text-xs text-destructive">
                    Missing {a.missing_tool_ids.length} tool{a.missing_tool_ids.length === 1 ? "" : "s"} the baseline has.
                  </p>
                )}
                {a.missing_kb.length > 0 && (
                  <p className="mt-1 text-xs text-destructive">
                    Missing knowledge: {a.missing_kb.slice(0, 6).join(", ")}
                    {a.missing_kb.length > 6 ? ` +${a.missing_kb.length - 6} more` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {parity?.alert_error && (
          <p className="mt-2 text-xs text-muted-foreground">Alert delivery issue: {parity.alert_error}</p>
        )}
      </div>

      {/* Mobile cards */}
      <div className="space-y-2 sm:hidden">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No users match.</p>
        ) : filtered.map((r) => (
          <button
            key={r.user_id}
            onClick={() => openEditor(r)}
            className="w-full rounded-xl border border-border bg-card/60 p-3 text-left"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="break-all text-sm font-medium">{r.email}</span>
              <Badge variant={r.agent_id ? (r.active ? "default" : "secondary") : "outline"}>
                {r.agent_id ? (r.active ? "assigned" : "paused") : "default"}
              </Badge>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {r.plan ?? "free"} · {r.status ?? "—"}
            </div>
            {r.agent_id && (
              <div className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                {r.label ? `${r.label} — ` : ""}{r.agent_id}
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-xl border border-border sm:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">User</th>
              <th className="px-3 py-2 text-left">Plan</th>
              <th className="px-3 py-2 text-left">Agent</th>
              <th className="px-3 py-2 text-left">Phone number ID</th>
              <th className="px-3 py-2 text-left">State</th>
              <th className="px-3 py-2 text-right">Manage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">No users match.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.user_id} className="hover:bg-muted/30">
                <td className="px-3 py-2">{r.email}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.plan ?? "free"} · {r.status ?? "—"}</td>
                <td className="px-3 py-2 font-mono text-xs">
                  {r.agent_id ? (
                    <span title={r.agent_id}>
                      {r.label ? <span className="font-sans">{r.label} · </span> : null}
                      {r.agent_id.slice(0, 18)}…
                    </span>
                  ) : <span className="text-muted-foreground">default</span>}
                </td>
                <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                  {r.phone_number_id ? `${r.phone_number_id.slice(0, 16)}…` : "default"}
                </td>
                <td className="px-3 py-2">
                  {r.agent_id
                    ? <Badge variant={r.active ? "default" : "secondary"}>{r.active ? "active" : "paused"}</Badge>
                    : <span className="text-muted-foreground">—</span>}
                  {r.updated_at && (
                    <div className="text-[11px] text-muted-foreground">
                      {format(new Date(r.updated_at), "MMM d, yyyy")}
                      {r.assigned_by_email ? ` · ${r.assigned_by_email}` : ""}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  <Button size="sm" variant="ghost" onClick={() => openEditor(r)}>
                    {r.agent_id ? "Edit" : "Assign"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent className="w-full sm:max-w-lg">
          {editing && (
            <>
              <SheetHeader>
                <SheetTitle className="break-all text-base">{editing.email}</SheetTitle>
                <SheetDescription>
                  Assign a dedicated ElevenLabs agent for this user's voice sessions and outbound calls.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-4">
                <Field label="Agent ID" hint="From the ElevenLabs dashboard, e.g. agent_…">
                  <Input
                    value={draft.agentId}
                    onChange={(e) => setDraft({ ...draft, agentId: e.target.value })}
                    placeholder="agent_…"
                    className="font-mono text-xs"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </Field>
                <Field label="Phone number ID" hint="Optional — the ElevenLabs number this agent calls from.">
                  <Input
                    value={draft.phoneNumberId}
                    onChange={(e) => setDraft({ ...draft, phoneNumberId: e.target.value })}
                    placeholder="phnum_…"
                    className="font-mono text-xs"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </Field>
                <Field label="Assistant name" hint="Shown to this user, e.g. “Jessica”. Blank = Plan.It Assistant.">
                  <Input
                    value={draft.personaName}
                    onChange={(e) => setDraft({ ...draft, personaName: e.target.value })}
                    placeholder="Plan.It Assistant"
                  />
                </Field>
                <Field label="Assistant phone" hint="Display number for the contact card, in E.164.">
                  <Input
                    value={draft.phoneNumber}
                    onChange={(e) => setDraft({ ...draft, phoneNumber: e.target.value })}
                    placeholder="+18175338844"
                    inputMode="tel"
                    className="font-mono text-xs"
                  />
                </Field>
                <Field label="Assistant email" hint="Mailbox this user's assistant replies from.">
                  <Input
                    value={draft.personaEmail}
                    onChange={(e) => setDraft({ ...draft, personaEmail: e.target.value })}
                    placeholder="assistant@example.com"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </Field>
                <Field label="Label" hint="Shown in the admin list, e.g. “Pod A”.">
                  <Input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
                </Field>
                <Field label="Notes">
                  <Textarea
                    value={draft.notes}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    rows={3}
                  />
                </Field>
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                  <span>
                    Active
                    <span className="block text-xs text-muted-foreground">
                      Paused assignments fall back to the default agent.
                    </span>
                  </span>
                  <Switch checked={draft.active} onCheckedChange={(v) => setDraft({ ...draft, active: v })} />
                </label>

                <div className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-medium">Outbound calling</div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={verifyMut.isPending || !editing.agent_id}
                      onClick={() => verifyMut.mutate(editing.user_id)}
                    >
                      <PhoneOutgoing className="mr-1.5 h-4 w-4" />
                      {verifyMut.isPending ? "Checking…" : "Verify outbound"}
                    </Button>
                  </div>
                  {!editing.agent_id && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Save an agent assignment first, then verify.
                    </p>
                  )}
                  {verifyMut.data && (
                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className={`flex items-center gap-1.5 font-medium ${verifyMut.data.ok ? "text-primary" : "text-destructive"}`}>
                        {verifyMut.data.ok
                          ? <CheckCircle2 className="h-4 w-4" />
                          : <AlertTriangle className="h-4 w-4" />}
                        {verifyMut.data.ok ? "Ready to place outbound calls" : "Not ready"}
                      </div>
                      <dl className="grid gap-1 sm:grid-cols-2">
                        <Row label="Agent" value={verifyMut.data.agent_name ?? verifyMut.data.agent_id ?? "—"} />
                        <Row label="Number" value={verifyMut.data.phone_number ?? "—"} />
                        <Row label="Provider" value={verifyMut.data.provider ?? "—"} />
                        <Row label="Outbound enabled" value={verifyMut.data.supports_outbound ? "Yes" : "No"} />
                        <Row
                          label="Number attached to"
                          value={verifyMut.data.assigned_agent_name ?? verifyMut.data.assigned_agent_id ?? "—"}
                        />
                        <Row label="Assignment match" value={verifyMut.data.assignment_matches ? "Yes" : "No"} />
                      </dl>
                      {verifyMut.data.problems.length > 0 && (
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-destructive">
                          {verifyMut.data.problems.map((p) => <li key={p}>{p}</li>)}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <SheetFooter className="mt-6 flex-col gap-2 sm:flex-row">
                <Button
                  className="w-full sm:w-auto"
                  disabled={draft.agentId.trim().length < 6 || saveMut.isPending}
                  onClick={() => saveMut.mutate({ userId: editing.user_id, ...draft })}
                >
                  Save assignment
                </Button>
                {editing.agent_id && (
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto"
                    disabled={clearMut.isPending}
                    onClick={() => clearMut.mutate(editing.user_id)}
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 sm:block">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-all font-medium">{value}</dd>
    </div>
  );
}
