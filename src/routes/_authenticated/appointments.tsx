import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listAppointments, upsertAppointment, deleteAppointment, toggleAppointmentDone,
} from "@/lib/data.functions";
import {
  getGoogleCalendarStatus, startGoogleCalendarConnect, disconnectGoogleCalendar, syncAppointment,
} from "@/lib/google-calendar.functions";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { CalendarClock, Plus, Pencil, Trash2, ExternalLink, Download, MapPin, Repeat, RefreshCw, Link2, Unlink, CheckCircle2 } from "lucide-react";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { useConfirm } from "@/components/confirm-dialog";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";
import { cn } from "@/lib/utils";
import { googleCalendarUrl, downloadIcs, WEEKDAY_LABELS, type AppointmentLike } from "@/lib/appointments-export";

export const Route = createFileRoute("/_authenticated/appointments")({
  head: () => ({ meta: [{ title: "Appointments — plan.It" }] }),
  component: AppointmentsView,
});

type Recurrence = "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
type Weekday = (typeof WEEKDAYS)[number];

type Draft = {
  id?: string;
  title: string;
  location: string;
  notes: string;
  starts_at: string; // datetime-local
  ends_at: string;
  all_day: boolean;
  recurrence: Recurrence;
  recur_interval: number;
  byweekday: Weekday[];
  is_private: boolean;
};

function emptyDraft(isPrivate = false): Draft {
  return {
    title: "", location: "", notes: "",
    starts_at: "", ends_at: "", all_day: false,
    recurrence: "none", recur_interval: 1, byweekday: [],
    is_private: isPrivate,
  };
}

function toIso(local: string, allDay: boolean): string | null {
  if (!local) return null;
  // For all-day with type=date we get YYYY-MM-DD; treat as UTC midnight
  if (allDay) {
    const d = new Date(`${local}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function fromIso(iso: string | null | undefined, allDay: boolean): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  if (allDay) return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function rowToDraft(r: any): Draft {
  return {
    id: r.id,
    title: r.title ?? "",
    location: r.location ?? "",
    notes: r.notes ?? "",
    starts_at: fromIso(r.starts_at, !!r.all_day),
    ends_at: fromIso(r.ends_at, !!r.all_day),
    all_day: !!r.all_day,
    recurrence: (r.recurrence ?? "none") as Recurrence,
    recur_interval: r.recur_interval ?? 1,
    byweekday: (r.byweekday ?? []) as Weekday[],
    is_private: !!r.is_private,
  };
}

function recurrenceLabel(r: AppointmentLike): string {
  const rec = r.recurrence ?? "none";
  if (rec === "none") return "One-time";
  const i = r.recur_interval ?? 1;
  if (r.byweekday && r.byweekday.length > 0) {
    return `Weekly · ${r.byweekday.map((d) => WEEKDAY_LABELS[d]).join(", ")}`;
  }
  if (rec === "custom" || i > 1) {
    const unit = rec === "weekly" ? "week" : rec === "monthly" ? "month" : rec === "yearly" ? "year" : "day";
    return `Every ${i} ${unit}${i > 1 ? "s" : ""}`;
  }
  return rec.charAt(0).toUpperCase() + rec.slice(1);
}

function AppointmentsView() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const baseKey = ["appointments", scope] as const;
  const qc = useQueryClient();
  const confirm = useConfirm();

  const list = useServerFn(listAppointments);
  const up = useServerFn(upsertAppointment);
  const del = useServerFn(deleteAppointment);
  const toggle = useServerFn(toggleAppointmentDone);

  const { data: items = [], isLoading } = useQuery({
    queryKey: baseKey,
    queryFn: () => list({ data: { private: isVault } }),
  });
  const inv = () => qc.invalidateQueries({ queryKey: baseKey });

  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const setDone = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => toggle({ data: v }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const starts = toIso(d.starts_at, d.all_day);
      if (!starts) throw new Error("Start date/time is required");
      await up({
        data: {
          id: d.id,
          title: d.title.trim(),
          location: d.location.trim() || null,
          notes: d.notes.trim() || null,
          starts_at: starts,
          ends_at: toIso(d.ends_at, d.all_day),
          all_day: d.all_day,
          recurrence: d.recurrence,
          recur_interval: d.recur_interval,
          byweekday: d.byweekday,
          is_private: d.is_private,
        },
      });
    },
    onSuccess: () => { inv(); setEditing(null); toast.success("Appointment saved"); },
    onError: (e: any) => toast.error(e.message ?? "Failed to save"),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [filter, setFilter] = useState<"upcoming" | "past" | "all">("upcoming");

  // ---- Google Calendar connection ----
  const statusFn = useServerFn(getGoogleCalendarStatus);
  const startFn = useServerFn(startGoogleCalendarConnect);
  const disconnectFn = useServerFn(disconnectGoogleCalendar);
  const syncFn = useServerFn(syncAppointment);
  const gStatus = useQuery({ queryKey: ["google-calendar-status"], queryFn: () => statusFn({}) });
  const connect = useMutation({
    mutationFn: () => startFn({ data: { origin: window.location.origin } }),
    onSuccess: (r) => { window.location.href = r.url; },
    onError: (e: any) => toast.error(e.message ?? "Could not start Google connect"),
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectFn({}),
    onSuccess: () => { toast.success("Google Calendar disconnected"); gStatus.refetch(); },
  });
  const syncOne = useMutation({
    mutationFn: (id: string) => syncFn({ data: { id } }),
    onSuccess: (r) => { if (r.synced) { toast.success("Synced to Google Calendar"); inv(); } else { toast.error("Connect Google Calendar first"); } },
    onError: (e: any) => toast.error(e.message ?? "Sync failed"),
  });

  useEffect(() => {
    const u = new URL(window.location.href);
    const g = u.searchParams.get("google");
    if (!g) return;
    if (g === "connected") toast.success("Google Calendar connected");
    else if (g === "error") toast.error(`Google Calendar: ${u.searchParams.get("reason") ?? "error"}`);
    u.searchParams.delete("google"); u.searchParams.delete("reason");
    window.history.replaceState({}, "", u.pathname + (u.search ? `?${u.searchParams.toString()}` : ""));
    gStatus.refetch();
  }, []);

  const sorted = useMemo(() => {
    const now = Date.now();
    const arr = (items as any[]).filter((r) => {
      const t = r.starts_at ? new Date(r.starts_at).getTime() : 0;
      if (filter === "upcoming") return t >= now - 86400000 || r.recurrence !== "none";
      if (filter === "past") return t < now && r.recurrence === "none";
      return true;
    });
    return [...arr].sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
  }, [items, filter]);

  async function deleteOne(r: any) {
    const ok = await confirm({
      title: `Delete "${r.title}"?`,
      confirmLabel: "Delete", destructive: true,
    });
    if (ok) remove.mutate(r.id);
  }

  return (
    <PageShell
      title="Appointments"
      subtitle="Schedule one-time or recurring appointments and add them to your calendar."
      action={
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} size="sm">
          <Plus className="mr-1 h-4 w-4" /> New
        </Button>
      }
    >
      <div className="mb-4 flex items-center gap-2">
        <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
          <SelectTrigger className="h-9 w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="upcoming">Upcoming</SelectItem>
            <SelectItem value="past">Past</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">{sorted.length} {sorted.length === 1 ? "item" : "items"}</span>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-card p-3">
        <div className="flex items-center gap-2 text-sm">
          {gStatus.data?.connected ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span>Google Calendar connected{gStatus.data.email ? ` as ${gStatus.data.email}` : ""}. New & edited appointments sync automatically.</span>
            </>
          ) : gStatus.data?.configured === false ? (
            <span className="text-muted-foreground">Google Calendar sync is not configured on this server.</span>
          ) : (
            <span className="text-muted-foreground">Connect Google Calendar to auto-sync appointments to your own calendar.</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {gStatus.data?.connected ? (
            <Button size="sm" variant="outline" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
              <Unlink className="mr-1 h-4 w-4" /> Disconnect
            </Button>
          ) : (
            <Button size="sm" onClick={() => connect.mutate()} disabled={connect.isPending || gStatus.data?.configured === false}>
              <Link2 className="mr-1 h-4 w-4" /> Connect Google Calendar
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="No appointments yet"
          description="Schedule your first one-time or recurring appointment."
          action={<Button onClick={() => setEditing(emptyDraft(defaultPrivate))}><Plus className="mr-1 h-4 w-4" /> New appointment</Button>}
        />
      ) : (
        <ul className="space-y-2">
          {sorted.map((r: any) => {
            const start = r.starts_at ? parseISO(r.starts_at) : null;
            const gUrl = googleCalendarUrl(r);
            return (
              <li
                key={r.id}
                className={cn(
                  "flex flex-wrap items-start gap-3 rounded-md border border-border/60 bg-card p-3",
                  r.done && "opacity-60",
                )}
              >
                <Checkbox
                  checked={!!r.done}
                  onCheckedChange={(v) => setDone.mutate({ id: r.id, done: !!v })}
                  className="mt-1"
                  aria-label="Mark done"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <div className={cn("font-medium", r.done && "line-through")}>{r.title}</div>
                    <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      <Repeat className="h-3 w-3" /> {recurrenceLabel(r)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm text-muted-foreground">
                    {start
                      ? r.all_day
                        ? format(new Date(r.starts_at.replace("Z", "")), "EEE, MMM d, yyyy") + " · all day"
                        : format(start, "EEE, MMM d, yyyy · h:mm a")
                      : "No date"}
                  </div>
                  {r.location ? (
                    <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {r.location}
                    </div>
                  ) : null}
                  {r.notes ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{r.notes}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {gStatus.data?.connected ? (
                    <Button
                      size="sm"
                      variant={r.google_event_id ? "ghost" : "outline"}
                      onClick={() => syncOne.mutate(r.id)}
                      disabled={syncOne.isPending}
                      title={r.google_event_id ? "Re-sync to your Google Calendar" : "Sync to your Google Calendar"}
                    >
                      <RefreshCw className={cn("mr-1 h-3.5 w-3.5", syncOne.isPending && "animate-spin")} />
                      {r.google_event_id ? "Synced" : "Sync"}
                    </Button>
                  ) : null}
                  <Button asChild size="sm" variant="outline" title="Add to Google Calendar">
                    <a href={gUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="mr-1 h-3.5 w-3.5" /> Google
                    </a>
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => downloadIcs(r)} title="Download .ics">
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(rowToDraft(r))}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteOne(r)} className="text-destructive hover:text-destructive">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit appointment" : "New appointment"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ap-title">Title</Label>
                <Input
                  id="ap-title"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="Dentist, Team standup, …"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
                <Label htmlFor="ap-allday" className="text-sm">All-day</Label>
                <Switch
                  id="ap-allday"
                  checked={editing.all_day}
                  onCheckedChange={(v) => setEditing({ ...editing, all_day: !!v })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ap-start">Starts</Label>
                  <Input
                    id="ap-start"
                    type={editing.all_day ? "date" : "datetime-local"}
                    value={editing.starts_at}
                    onChange={(e) => setEditing({ ...editing, starts_at: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ap-end">Ends (optional)</Label>
                  <Input
                    id="ap-end"
                    type={editing.all_day ? "date" : "datetime-local"}
                    value={editing.ends_at}
                    onChange={(e) => setEditing({ ...editing, ends_at: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ap-loc">Location</Label>
                <Input
                  id="ap-loc"
                  value={editing.location}
                  onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                  placeholder="Address, room, or link"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ap-notes">Notes</Label>
                <Textarea
                  id="ap-notes"
                  rows={3}
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                />
              </div>

              <VaultToggle
                value={editing.is_private}
                onChange={(v) => setEditing({ ...editing, is_private: v })}
                idSuffix="appt"
              />

              <div className="rounded-md border border-border/60 p-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Repeats</Label>
                    <Select
                      value={editing.recurrence}
                      onValueChange={(v) => setEditing({ ...editing, recurrence: v as Recurrence })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Doesn't repeat</SelectItem>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="yearly">Yearly</SelectItem>
                        <SelectItem value="custom">Custom interval</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {editing.recurrence !== "none" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="ap-interval">
                        Every
                      </Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="ap-interval"
                          type="number"
                          min={1}
                          max={365}
                          value={editing.recur_interval}
                          onChange={(e) => setEditing({ ...editing, recur_interval: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-20"
                        />
                        <span className="text-sm text-muted-foreground">
                          {editing.recurrence === "weekly" || editing.byweekday.length > 0 ? "week(s)"
                            : editing.recurrence === "monthly" ? "month(s)"
                            : editing.recurrence === "yearly" ? "year(s)"
                            : "day(s)"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {(editing.recurrence === "weekly" || editing.recurrence === "custom") && (
                  <div className="space-y-1.5">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Repeat on</Label>
                    <div className="flex flex-wrap gap-1">
                      {WEEKDAYS.map((d) => {
                        const active = editing.byweekday.includes(d);
                        return (
                          <button
                            type="button"
                            key={d}
                            onClick={() => {
                              const next = active
                                ? editing.byweekday.filter((x) => x !== d)
                                : [...editing.byweekday, d];
                              setEditing({ ...editing, byweekday: next });
                            }}
                            className={cn(
                              "h-8 w-10 rounded-md border text-xs font-medium transition",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background text-muted-foreground hover:bg-muted",
                            )}
                            aria-pressed={active}
                          >
                            {WEEKDAY_LABELS[d]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              onClick={() => editing && save.mutate(editing)}
              disabled={!editing?.title.trim() || !editing?.starts_at || save.isPending}
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}