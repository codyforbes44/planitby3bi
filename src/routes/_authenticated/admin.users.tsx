import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  listAdminUsers, grantAdmin, revokeAdmin, endUserTrial,
  type AdminUserRow,
} from "@/lib/admin.functions";
import { format } from "date-fns";
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from "lucide-react";
import { appMeta } from "@/lib/seo";
import { RecordCard, RecordCards, RecordEmpty, RecordField, RecordTable } from "@/components/record-card";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => appMeta("Users"),
  component: UsersPage,
});

type SortKey = "email" | "plan" | "status" | "trial_ends_at" | "created_at";

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function UsersPage() {
  const list = useServerFn(listAdminUsers);
  const grant = useServerFn(grantAdmin);
  const revoke = useServerFn(revokeAdmin);
  const endTrial = useServerFn(endUserTrial);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () => list({ data: { search: search.trim() || null, limit: 200 } }),
  });

  const sorted = useMemo(() => {
    const arr = [...users];
    arr.sort((a, b) => {
      const av = (a as unknown as Record<string, unknown>)[sortKey];
      const bv = (b as unknown as Record<string, unknown>)[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [users, sortKey, sortDir]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir("asc"); }
  };

  const run = async (p: Promise<unknown>, msg: string) => {
    try {
      await p;
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
      qc.invalidateQueries({ queryKey: ["is-admin"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by email…"
          className="w-full sm:max-w-sm"
          autoCapitalize="none"
          spellCheck={false}
        />
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <span className="text-xs text-muted-foreground">{sorted.length} users</span>
          <Button size="sm" variant="outline" className="ml-auto sm:ml-0" onClick={() => downloadCsv(`users-${new Date().toISOString().slice(0,10)}.csv`, sorted as unknown as Record<string, unknown>[])} disabled={sorted.length === 0}>
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
        </div>
      </div>

      {/* Phones: sort control + stacked cards instead of a sideways-scrolling table */}
      <div className="flex items-center gap-2 sm:hidden">
        <label className="text-xs text-muted-foreground" htmlFor="users-sort">Sort</label>
        <select
          id="users-sort"
          value={`${sortKey}:${sortDir}`}
          onChange={(e) => {
            const [k, d] = e.target.value.split(":");
            setSortKey(k as SortKey);
            setSortDir(d as "asc" | "desc");
          }}
          className="h-10 flex-1 rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="created_at:desc">Newest first</option>
          <option value="created_at:asc">Oldest first</option>
          <option value="email:asc">Email A–Z</option>
          <option value="plan:asc">Plan</option>
          <option value="status:asc">Status</option>
          <option value="trial_ends_at:asc">Trial ends soonest</option>
        </select>
      </div>
      <RecordCards>
        {isLoading || sorted.length === 0 ? (
          <RecordEmpty loading={isLoading} empty="No users." />
        ) : sorted.map((u) => (
          <RecordCard
            key={u.user_id}
            title={u.email}
            meta={`${u.user_id.slice(0, 8)}… · joined ${format(new Date(u.created_at), "MMM d, yyyy")}`}
            badges={
              <>
                <Badge variant="outline" className="capitalize">{u.plan ?? "—"}</Badge>
                {u.is_admin && <Badge className="bg-primary/15 text-primary hover:bg-primary/15">admin</Badge>}
              </>
            }
            actions={
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-10 flex-1"
                  onClick={() =>
                    u.is_admin
                      ? run(revoke({ data: { userId: u.user_id } }), "Revoked admin")
                      : run(grant({ data: { userId: u.user_id } }), "Granted admin")
                  }
                >
                  {u.is_admin ? "Revoke admin" : "Make admin"}
                </Button>
                {u.status === "trialing" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-10 flex-1"
                    onClick={() => run(endTrial({ data: { userId: u.user_id } }), "Trial ended")}
                  >
                    End trial
                  </Button>
                )}
              </>
            }
          >
            <RecordField label="Status">
              <span className="capitalize">{u.status ?? "—"}</span>
            </RecordField>
            <RecordField label="Trial ends">
              {u.trial_ends_at ? format(new Date(u.trial_ends_at), "MMM d, yyyy") : "—"}
            </RecordField>
          </RecordCard>
        ))}
      </RecordCards>

      <RecordTable>
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <Th k="email" current={sortKey} dir={sortDir} onClick={toggleSort}>User</Th>
              <Th k="plan" current={sortKey} dir={sortDir} onClick={toggleSort}>Plan</Th>
              <Th k="status" current={sortKey} dir={sortDir} onClick={toggleSort}>Status</Th>
              <Th k="trial_ends_at" current={sortKey} dir={sortDir} onClick={toggleSort}>Trial ends</Th>
              <Th k="created_at" current={sortKey} dir={sortDir} onClick={toggleSort}>Created</Th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
            ) : sorted.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">No users.</td></tr>
            ) : (
              sorted.map((u) => (
                <Row
                  key={u.user_id}
                  u={u}
                  onGrant={() => run(grant({ data: { userId: u.user_id } }), "Granted admin")}
                  onRevoke={() => run(revoke({ data: { userId: u.user_id } }), "Revoked admin")}
                  onEndTrial={() => run(endTrial({ data: { userId: u.user_id } }), "Trial ended")}
                />
              ))
            )}
          </tbody>
      </RecordTable>
    </div>
  );
}

function Th({ k, current, dir, onClick, children }: {
  k: SortKey; current: SortKey; dir: "asc" | "desc"; onClick: (k: SortKey) => void; children: React.ReactNode;
}) {
  const Icon = current !== k ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className="px-3 py-2 text-left">
      <button type="button" onClick={() => onClick(k)} className="inline-flex items-center gap-1 hover:text-foreground">
        {children}
        <Icon className="h-3 w-3 opacity-60" />
      </button>
    </th>
  );
}

function Row({
  u, onGrant, onRevoke, onEndTrial,
}: {
  u: AdminUserRow;
  onGrant: () => void; onRevoke: () => void; onEndTrial: () => void;
}) {
  return (
    <tr>
      <td className="px-3 py-2">
        <div className="font-medium">{u.email}</div>
        <div className="text-xs text-muted-foreground">{u.user_id.slice(0, 8)}…</div>
      </td>
      <td className="px-3 py-2">
        <Badge variant="outline" className="capitalize">{u.plan ?? "—"}</Badge>
        {u.is_admin && <Badge className="ml-1 bg-primary/15 text-primary hover:bg-primary/15">admin</Badge>}
      </td>
      <td className="px-3 py-2 capitalize">{u.status ?? "—"}</td>
      <td className="px-3 py-2 text-muted-foreground">
        {u.trial_ends_at ? format(new Date(u.trial_ends_at), "MMM d, yyyy") : "—"}
      </td>
      <td className="px-3 py-2 text-muted-foreground">{format(new Date(u.created_at), "MMM d, yyyy")}</td>
      <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
        {u.is_admin ? (
          <Button size="sm" variant="ghost" onClick={onRevoke}>Revoke admin</Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={onGrant}>Make admin</Button>
        )}
        {u.status === "trialing" && (
          <Button size="sm" variant="ghost" onClick={onEndTrial}>End trial</Button>
        )}
      </td>
    </tr>
  );
}