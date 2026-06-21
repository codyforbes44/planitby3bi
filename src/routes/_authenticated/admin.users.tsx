import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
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

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: UsersPage,
});

function UsersPage() {
  const list = useServerFn(listAdminUsers);
  const grant = useServerFn(grantAdmin);
  const revoke = useServerFn(revokeAdmin);
  const endTrial = useServerFn(endUserTrial);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () => list({ data: { search: search.trim() || null, limit: 200 } }),
  });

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
      <div className="flex items-center gap-2">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by email…" className="max-w-sm" />
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">User</th>
              <th className="px-3 py-2 text-left">Plan</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Trial ends</th>
              <th className="px-3 py-2 text-left">Created</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">No users.</td></tr>
            ) : (
              users.map((u) => (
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
        </table>
      </div>
    </div>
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