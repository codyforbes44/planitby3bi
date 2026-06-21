import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAdminAudit } from "@/lib/admin.functions";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  component: AuditPage,
});

function AuditPage() {
  const list = useServerFn(listAdminAudit);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-audit"], queryFn: () => list({}),
  });

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left">When</th>
            <th className="px-3 py-2 text-left">Actor</th>
            <th className="px-3 py-2 text-left">Action</th>
            <th className="px-3 py-2 text-left">Target</th>
            <th className="px-3 py-2 text-left">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading ? (
            <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No admin actions yet.</td></tr>
          ) : rows.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{format(new Date(r.created_at), "MMM d, h:mm a")}</td>
              <td className="px-3 py-2">{r.actor_email ?? r.actor.slice(0, 8)}</td>
              <td className="px-3 py-2 font-mono text-xs">{r.action}</td>
              <td className="px-3 py-2">{r.target_email ?? r.target_user?.slice(0, 8) ?? "—"}</td>
              <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{JSON.stringify(r.details)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}