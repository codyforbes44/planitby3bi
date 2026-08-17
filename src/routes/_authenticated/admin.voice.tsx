import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listVoiceCalls, type VoiceToolCallRow } from "@/lib/admin.functions";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import { appMeta } from "@/lib/seo";
import {
  ADMIN_AGENT_ID as AGENT_ID,
  ADMIN_AGENT_PHONE_NUMBER as AGENT_PHONE_NUMBER,
  ADMIN_AGENT_PHONE_NUMBER_ID as AGENT_PHONE_NUMBER_ID,
} from "@/lib/agent-config";
import { RecordCard, RecordCards, RecordEmpty, RecordField, RecordTable } from "@/components/record-card";

export const Route = createFileRoute("/_authenticated/admin/voice")({
  head: () => appMeta("Voice usage"),
  component: VoicePage,
});

function VoicePage() {
  const list = useServerFn(listVoiceCalls);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [tool, setTool] = useState<string>("all");
  const { data: rows = [], isLoading, refetch } = useQuery({
    queryKey: ["voice-calls", onlyErrors, tool],
    queryFn: () => list({ data: { onlyErrors, tool: tool === "all" ? null : tool, limit: 300 } }),
  });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<VoiceToolCallRow | null>(null);

  const tools = useMemo(
    () => Array.from(new Set(rows.map((r) => r.tool))).sort(),
    [rows],
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.actor_email ?? ""} ${r.tool} ${r.error_message ?? ""}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const stats = useMemo(() => {
    const total = rows.length;
    const errors = rows.filter((r) => !r.ok).length;
    const latencies = rows.map((r) => r.latency_ms ?? 0).filter((n) => n > 0).sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
    const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
    return { total, errors, errorRate: total ? Math.round((errors / total) * 1000) / 10 : 0, p50, p95 };
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-3 text-sm">
        <div className="font-medium">plan.It voice agent</div>
        <dl className="mt-2 grid gap-1 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Phone</dt>
            <dd>
              <a className="underline" href={`tel:${AGENT_PHONE_NUMBER}`}>
                (817) 533-8844
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Agent ID</dt>
            <dd className="truncate font-mono text-xs">{AGENT_ID}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Phone number ID</dt>
            <dd className="truncate font-mono text-xs">{AGENT_PHONE_NUMBER_ID}</dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Calls" value={stats.total} />
        <Stat label="Errors" value={`${stats.errors} (${stats.errorRate}%)`} tone={stats.errors ? "warn" : "ok"} />
        <Stat label="p50 latency" value={`${stats.p50} ms`} />
        <Stat label="p95 latency" value={`${stats.p95} ms`} tone={stats.p95 > 800 ? "warn" : "ok"} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by email, tool, or error…"
          className="w-full sm:max-w-sm"
          autoCapitalize="none"
          spellCheck={false}
        />
        <select
          value={tool}
          onChange={(e) => setTool(e.target.value)}
          aria-label="Filter by tool"
          className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm sm:h-9 sm:flex-none"
        >
          <option value="all">All tools</option>
          {tools.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <Switch checked={onlyErrors} onCheckedChange={setOnlyErrors} />
          Only errors
        </label>
        <Button size="sm" variant="outline" onClick={() => refetch()} className="ml-auto">Refresh</Button>
      </div>

      <RecordCards>
        {isLoading || filtered.length === 0 ? (
          <RecordEmpty loading={isLoading} empty="No voice tool calls yet." />
        ) : filtered.map((r) => (
          <RecordCard
            key={r.id}
            onClick={() => setSelected(r)}
            title={r.actor_email ?? r.user_id?.slice(0, 8) ?? "—"}
            meta={format(new Date(r.created_at), "MMM d, h:mm:ss a")}
            badges={
              <>
                <Badge variant="outline" className="font-mono text-[10px]">{r.tool}</Badge>
                <Badge variant={r.ok ? "secondary" : "destructive"}>{r.ok ? "ok" : r.error_code ?? "error"}</Badge>
              </>
            }
          >
            <RecordField label="Latency">{r.latency_ms ?? "—"} ms</RecordField>
            <RecordField label="Details">Tap to view</RecordField>
          </RecordCard>
        ))}
      </RecordCards>

      <RecordTable>
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">When</th>
              <th className="px-3 py-2 text-left">User</th>
              <th className="px-3 py-2 text-left">Tool</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-right">Latency</th>
              <th className="px-3 py-2 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">No voice tool calls yet.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id} className="hover:bg-muted/30">
                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{format(new Date(r.created_at), "MMM d, h:mm:ss a")}</td>
                <td className="px-3 py-2">{r.actor_email ?? r.user_id?.slice(0, 8) ?? "—"}</td>
                <td className="px-3 py-2"><Badge variant="outline" className="font-mono text-[10px]">{r.tool}</Badge></td>
                <td className="px-3 py-2">
                  {r.ok ? <span className="text-emerald-600">ok</span>
                    : <span className="text-destructive">{r.error_code ?? "error"}</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{r.latency_ms ?? "—"} ms</td>
                <td className="px-3 py-2 text-right">
                  <Button size="sm" variant="ghost" onClick={() => setSelected(r)}>View</Button>
                </td>
              </tr>
            ))}
          </tbody>
      </RecordTable>

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full sm:max-w-lg">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="font-mono text-base">{selected.tool}</SheetTitle>
                <SheetDescription>
                  {format(new Date(selected.created_at), "MMM d, yyyy 'at' h:mm:ss a")}
                  {selected.conversation_id ? ` · ${selected.conversation_id.slice(0, 12)}` : ""}
                </SheetDescription>
              </SheetHeader>
              <dl className="mt-4 space-y-3 text-sm">
                <Row label="User" value={selected.actor_email ?? selected.user_id ?? "—"} />
                <Row label="Status" value={selected.ok ? "ok" : `${selected.error_code} — ${selected.error_message ?? ""}`} />
                <Row label="Latency" value={`${selected.latency_ms ?? "—"} ms`} />
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Args</dt>
                  <dd>
                    <pre className="mt-1 max-h-96 overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
{JSON.stringify(selected.args, null, 2)}
                    </pre>
                  </dd>
                </div>
              </dl>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-xl border border-border bg-card/60 px-3 py-2">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={tone === "warn" ? "text-base font-semibold text-amber-600" : "text-base font-semibold"}>{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}