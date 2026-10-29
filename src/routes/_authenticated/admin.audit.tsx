import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAdminAudit, type AdminAuditRow } from "@/lib/admin.functions";
import { auditActorLabel } from "@/lib/admin-audit";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import { appMeta } from "@/lib/seo";
import { RecordCard, RecordCards, RecordEmpty, RecordField, RecordTable } from "@/components/record-card";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => appMeta("Audit log"),
  component: AuditPage,
});

function AuditPage() {
  const list = useServerFn(listAdminAudit);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-audit"], queryFn: () => list({}),
  });

  const [actionFilter, setActionFilter] = useState<string>("all");
  const [actorSearch, setActorSearch] = useState("");
  const [selected, setSelected] = useState<AdminAuditRow | null>(null);

  const actions = useMemo(
    () => Array.from(new Set(rows.map((r) => r.action))).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = actorSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (actionFilter !== "all" && r.action !== actionFilter) return false;
      if (q) {
        const hay = `${r.actor_email ?? ""} ${r.target_email ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, actionFilter, actorSearch]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={actorSearch}
          onChange={(e) => setActorSearch(e.target.value)}
          placeholder="Filter by email…"
          className="w-full sm:max-w-sm"
          autoCapitalize="none"
          spellCheck={false}
        />
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          aria-label="Filter by action"
          className="h-10 flex-1 rounded-md border border-input bg-background px-2 text-sm sm:h-9 sm:flex-none"
        >
          <option value="all">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <span className="ml-auto text-xs text-muted-foreground">{filtered.length} of {rows.length}</span>
      </div>

      <RecordCards>
        {isLoading || filtered.length === 0 ? (
          <RecordEmpty loading={isLoading} empty="No admin actions yet." />
        ) : filtered.map((r) => (
          <RecordCard
            key={r.id}
            onClick={() => setSelected(r)}
            title={auditActorLabel(r.actor, r.actor_email)}
            meta={format(new Date(r.created_at), "MMM d, yyyy 'at' h:mm a")}
            badges={<Badge variant="outline" className="font-mono text-[10px]">{r.action}</Badge>}
          >
            <RecordField label="Target">{r.target_email ?? r.target_user?.slice(0, 8) ?? "—"}</RecordField>
            <RecordField label="Details">Tap to view</RecordField>
          </RecordCard>
        ))}
      </RecordCards>

      <RecordTable>
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left">When</th>
            <th className="px-3 py-2 text-left">Actor</th>
            <th className="px-3 py-2 text-left">Action</th>
            <th className="px-3 py-2 text-left">Target</th>
            <th className="px-3 py-2 text-right">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading ? (
            <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
          ) : filtered.length === 0 ? (
            <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No admin actions yet.</td></tr>
          ) : filtered.map((r) => (
            <tr key={r.id} className="hover:bg-muted/30">
              <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{format(new Date(r.created_at), "MMM d, h:mm a")}</td>
              <td className="px-3 py-2">{auditActorLabel(r.actor, r.actor_email)}</td>
              <td className="px-3 py-2"><Badge variant="outline" className="font-mono text-[10px]">{r.action}</Badge></td>
              <td className="px-3 py-2">{r.target_email ?? r.target_user?.slice(0, 8) ?? "—"}</td>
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
                <SheetTitle className="font-mono text-base">{selected.action}</SheetTitle>
                <SheetDescription>
                  {format(new Date(selected.created_at), "MMM d, yyyy 'at' h:mm a")}
                </SheetDescription>
              </SheetHeader>
              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Actor</dt>
                  <dd>{auditActorLabel(selected.actor, selected.actor_email, false)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Target</dt>
                  <dd>{selected.target_email ?? selected.target_user ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Details</dt>
                  <dd>
                    <pre className="mt-1 max-h-96 overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
{JSON.stringify(selected.details, null, 2)}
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