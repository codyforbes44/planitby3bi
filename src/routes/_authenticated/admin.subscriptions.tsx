import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { listAdminUsers, overrideSubscription, type AdminUserRow } from "@/lib/admin.functions";
import { appMeta } from "@/lib/seo";
import { RecordCard, RecordCards, RecordEmpty, RecordTable } from "@/components/record-card";

export const Route = createFileRoute("/_authenticated/admin/subscriptions")({
  head: () => appMeta("Subscriptions"),
  component: SubsPage,
});

const PLANS = ["free", "pro", "family"] as const;
const STATUSES = ["trialing", "active", "past_due", "canceled", "expired"] as const;

function SubsPage() {
  const list = useServerFn(listAdminUsers);
  const override = useServerFn(overrideSubscription);
  const qc = useQueryClient();
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: users = [] } = useQuery({
    queryKey: ["admin-subs"],
    queryFn: () => list({ data: { limit: 500 } }),
  });

  const filtered = users.filter(
    (u: AdminUserRow) =>
      (planFilter === "all" || u.plan === planFilter) &&
      (statusFilter === "all" || u.status === statusFilter),
  );

  const save = async (u: AdminUserRow, fd: FormData) => {
    try {
      await override({
        data: {
          userId: u.user_id,
          plan: String(fd.get("plan")) as any,
          status: String(fd.get("status")) as any,
          trialEndsAt: String(fd.get("trial") || "") || null,
        },
      });
      toast.success("Subscription updated");
      qc.invalidateQueries({ queryKey: ["admin-subs"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={planFilter} onValueChange={setPlanFilter}>
          <SelectTrigger className="h-10 min-w-0 flex-1 sm:h-9 sm:w-36 sm:flex-none"><SelectValue placeholder="Plan" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All plans</SelectItem>
            {PLANS.map((p) => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-10 min-w-0 flex-1 sm:h-9 sm:w-40 sm:flex-none"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="w-full text-xs text-muted-foreground sm:w-auto">{filtered.length} of {users.length}</div>
      </div>

      {/* Phones: each subscription is its own editable card */}
      <RecordCards>
        {filtered.length === 0 ? (
          <RecordEmpty empty="No subscriptions match." />
        ) : filtered.map((u: AdminUserRow) => (
          <RecordCard key={u.user_id} title={u.email}>
            <form
              onSubmit={(e) => { e.preventDefault(); save(u, new FormData(e.currentTarget)); }}
              className="col-span-2 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[10px] uppercase tracking-widest text-muted-foreground">
                  Plan
                  <select name="plan" defaultValue={u.plan ?? "free"} className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm capitalize text-foreground">
                    {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-[10px] uppercase tracking-widest text-muted-foreground">
                  Status
                  <select name="status" defaultValue={u.status ?? "expired"} className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm capitalize text-foreground">
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              </div>
              <label className="block space-y-1 text-[10px] uppercase tracking-widest text-muted-foreground">
                Trial ends
                <Input name="trial" type="date" defaultValue={u.trial_ends_at ? u.trial_ends_at.slice(0, 10) : ""} className="h-10 text-foreground" />
              </label>
              <Button size="sm" type="submit" className="min-h-10 w-full">Save changes</Button>
            </form>
          </RecordCard>
        ))}
      </RecordCards>

      <RecordTable>
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">User</th>
              <th className="px-3 py-2 text-left">Plan</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Trial ends</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((u: AdminUserRow) => (
              <tr key={u.user_id}>
                <td className="px-3 py-2">{u.email}</td>
                <td className="px-3 py-2">
                  <form id={`f-${u.user_id}`} onSubmit={(e) => { e.preventDefault(); save(u, new FormData(e.currentTarget)); }} className="contents">
                    <select name="plan" defaultValue={u.plan ?? "free"} className="rounded-md border border-input bg-background px-2 py-1 text-sm">
                      {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </form>
                </td>
                <td className="px-3 py-2">
                  <select name="status" form={`f-${u.user_id}`} defaultValue={u.status ?? "expired"} className="rounded-md border border-input bg-background px-2 py-1 text-sm">
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <Input
                    name="trial"
                    form={`f-${u.user_id}`}
                    type="date"
                    defaultValue={u.trial_ends_at ? u.trial_ends_at.slice(0, 10) : ""}
                    className="h-8 max-w-[160px]"
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <Button size="sm" type="submit" form={`f-${u.user_id}`}>Save</Button>
                </td>
              </tr>
            ))}
          </tbody>
      </RecordTable>
    </div>
  );
}