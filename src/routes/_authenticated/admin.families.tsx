import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAdminFamilies } from "@/lib/admin.functions";
import { format } from "date-fns";
import { appMeta } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/families")({
  head: () => appMeta("Families"),
  component: FamiliesPage,
});

function FamiliesPage() {
  const list = useServerFn(listAdminFamilies);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-families"], queryFn: () => list({}),
  });

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left">Family</th>
            <th className="px-3 py-2 text-left">Owner</th>
            <th className="px-3 py-2 text-left">Seats</th>
            <th className="px-3 py-2 text-left">Created</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading ? (
            <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">Loading…</td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">No families yet.</td></tr>
          ) : rows.map((f) => (
            <tr key={f.family_id}>
              <td className="px-3 py-2 font-medium">{f.name}</td>
              <td className="px-3 py-2">{f.owner_email ?? f.owner_id.slice(0, 8)}</td>
              <td className="px-3 py-2">{f.seats_used} / {f.seat_limit}</td>
              <td className="px-3 py-2 text-muted-foreground">{format(new Date(f.created_at), "MMM d, yyyy")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}