import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminOverview } from "@/lib/admin.functions";
import { appMeta } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => appMeta("Admin overview"),
  component: Overview,
});

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-2 font-serif text-3xl">{value}</div>
    </div>
  );
}

function Overview() {
  const fn = useServerFn(getAdminOverview);
  const { data, isLoading } = useQuery({ queryKey: ["admin-overview"], queryFn: () => fn({}) });

  if (isLoading || !data) return <div className="text-sm text-muted-foreground">Loading…</div>;
  const subs = data.subscriptions ?? {};
  const statuses = data.statuses ?? {};

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total users" value={data.users} />
        <Stat label="Families" value={data.families} />
        <Stat label="Open messages" value={data.open_messages} />
        <Stat label="Pending invites" value={data.pending_invites} />
        <Stat label="Free" value={subs.free ?? 0} />
        <Stat label="Pro" value={subs.pro ?? 0} />
        <Stat label="Family" value={subs.family ?? 0} />
        <Stat label="Trial ending ≤3d" value={data.trialing_endingsoon} />
      </div>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Status breakdown</div>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {Object.entries(statuses).map(([k, v]) => (
            <span key={k} className="rounded-full bg-muted px-3 py-1">
              {k}: <strong>{v as number}</strong>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}