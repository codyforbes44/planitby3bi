import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listCalls, upsertCall, deleteCall, bulkDelete } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Phone, Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { ListItem } from "@/components/list-item";
import { VirtualList } from "@/components/virtual-list";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { useConfirm } from "@/components/confirm-dialog";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";
import { OutboundRetryBanner } from "@/components/outbound-retry-banner";

export const Route = createFileRoute("/_authenticated/calls")({
  head: () => ({ meta: [{ title: "Calls — plan.It" }] }),
  component: () => <CallsView />,
});

type Status =
  | "pending" | "completed" | "missed"
  | "voicemail" | "no_answer" | "follow_up" | "cancelled";

const STATUS_LABELS: Record<Status, string> = {
  pending: "Pending",
  completed: "Completed",
  missed: "Missed",
  voicemail: "Voicemail",
  no_answer: "No answer",
  follow_up: "Follow up",
  cancelled: "Cancelled",
};

type Draft = {
  id?: string;
  contact_name: string;
  phone: string;
  purpose: string;
  scheduled_at: string; // datetime-local string
  status: Status;
  disposition: string;
  follow_up_at: string;
  notes: string;
  is_private: boolean;
};

function emptyDraft(isPrivate = false): Draft {
  return {
    contact_name: "", phone: "", purpose: "",
    scheduled_at: "", status: "pending",
    disposition: "", follow_up_at: "", notes: "", is_private: isPrivate,
  };
}

function toIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function fromIso(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // Format YYYY-MM-DDTHH:mm for datetime-local
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CallsView() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const baseKey = ["calls", scope] as const;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listCalls);
  const up = useServerFn(upsertCall);
  const del = useServerFn(deleteCall);
  const bulk = useServerFn(bulkDelete);

  const { data: items = [], isLoading } = useQuery({ queryKey: baseKey, queryFn: () => list({ data: { private: isVault } }) });
  const inv = () => qc.invalidateQueries({ queryKey: baseKey });

  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "calls", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); setSelectMode(false); },
  });
  const quickStatus = useMutation({
    mutationFn: (v: { row: any; status: Status }) =>
      up({ data: {
        id: v.row.id,
        contact_name: v.row.contact_name,
        phone: v.row.phone,
        purpose: v.row.purpose,
        scheduled_at: v.row.scheduled_at,
        status: v.status,
        disposition: v.row.disposition,
        follow_up_at: v.row.follow_up_at,
      } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await up({ data: {
        id: d.id,
        contact_name: d.contact_name.trim(),
        phone: d.phone.trim() || null,
        purpose: d.purpose.trim() || null,
        scheduled_at: toIso(d.scheduled_at),
        status: d.status,
        disposition: d.disposition.trim() || null,
        follow_up_at: toIso(d.follow_up_at),
        notes: d.notes.trim() || null,
        is_private: d.is_private,
      } });
    },
    onSuccess: () => {
      inv();
      qc.invalidateQueries({ queryKey: ["calls"] });
      qc.invalidateQueries({ queryKey: ["vault-items"] });
      setEditing(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("open");
  const [sort, setSort] = useState("scheduled");

  const filtered = useMemo(() => {
    let arr = items
      .filter((c) => {
        if (status === "all") return true;
        if (status === "agent") return !!c.is_agent_call;
        if (status === "open") return c.status === "pending" || c.status === "follow_up";
        return c.status === status;
      })
      .filter((c) => {
        if (!q) return true;
        const hay = `${c.contact_name} ${c.phone ?? ""} ${c.purpose ?? ""} ${c.disposition ?? ""}`.toLowerCase();
        return hay.includes(q.toLowerCase());
      });
    if (sort === "name") arr = [...arr].sort((a, b) => a.contact_name.localeCompare(b.contact_name));
    else if (sort === "status") arr = [...arr].sort((a, b) => a.status.localeCompare(b.status));
    else arr = [...arr].sort((a, b) => (a.scheduled_at ?? "9999").localeCompare(b.scheduled_at ?? "9999"));
    return arr;
  }, [items, status, q, sort]);

  const toggleSelect = useCallback((id: string, v: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (v) next.add(id); else next.delete(id);
      if (next.size === 0) setSelectMode(false);
      return next;
    });
  }, []);

  async function deleteOne(c: any) {
    const ok = await confirm({
      title: `Delete call to "${c.contact_name}"?`,
      confirmLabel: "Delete", destructive: true,
    });
    if (ok) remove.mutate(c.id);
  }

  return (
    <PageShell
      title="Calls"
      subtitle="Phone calls to make and their dispositions."
      action={
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} size="icon" className="h-10 w-10 md:hidden" aria-label="New call">
          <Plus className="h-4 w-4" />
        </Button>
      }
    >
      <OutboundRetryBanner />
      <div className="mb-3 flex justify-end">
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="hidden h-10 gap-2 md:inline-flex">
          <Plus className="h-4 w-4" />New
        </Button>
      </div>

      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "scheduled", label: "scheduled" },
          { value: "name", label: "name" },
          { value: "status", label: "status" },
        ]}
        status={status} onStatus={setStatus}
        statusOptions={[
          { value: "open", label: "Open" },
          { value: "agent", label: "Agent calls" },
          { value: "pending", label: "Pending" },
          { value: "follow_up", label: "Follow up" },
          { value: "completed", label: "Completed" },
          { value: "missed", label: "Missed" },
          { value: "voicemail", label: "Voicemail" },
          { value: "no_answer", label: "No answer" },
          { value: "cancelled", label: "Cancelled" },
          { value: "all", label: "All" },
        ]}
      />

      {selectMode && (
        <div className="mb-2 flex items-center justify-between rounded-md bg-muted/60 px-3 py-2 text-xs">
          <span>Select mode</span>
          <Button variant="ghost" size="sm" onClick={() => { setSelectMode(false); setSelected(new Set()); }}>Done</Button>
        </div>
      )}

      {isLoading ? (
        <ListSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Phone className="h-5 w-5" />}
          title="No calls"
          description="Track phone calls you need to make and log how each one went."
          action={
            <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="gap-2">
              <Plus className="h-4 w-4" />New call
            </Button>
          }
        />
      ) : (
        <VirtualList
          items={filtered}
          ariaLabel="Calls"
          estimateSize={88}
          className="space-y-2"
          renderItem={(c) => {
            const closed = c.status === "completed" || c.status === "cancelled";
            const leading = (
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                closed ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
              }`}>
                <Phone className="h-3.5 w-3.5" />
              </span>
            );
            const meta = (
              <>
                <span>{STATUS_LABELS[c.status as Status] ?? c.status}</span>
                {c.phone && <span>{c.phone}</span>}
                {c.scheduled_at && (
                  <span>{c.is_agent_call ? "scheduled " : ""}{format(parseISO(c.scheduled_at), "MMM d, p")}</span>
                )}
                {c.placed_at && <span>placed {format(parseISO(c.placed_at), "MMM d, p")}</span>}
                {(c.notes || c.disposition) && (
                  <span className="truncate">{c.notes || c.disposition}</span>
                )}
                {(c as any).voicemail_left && <span className="text-primary">voicemail left</span>}
                {(c as any).callback_at && (
                  <span>callback {format(parseISO((c as any).callback_at), "MMM d, p")}</span>
                )}
              </>
            );
            const agentBadge = c.is_agent_call ? (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-primary">
                {c.outbound_mode === "scheduled" ? "auto · scheduled" : "auto"}
              </span>
            ) : null;
            const trailing = c.follow_up_at ? (
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                follow-up {format(parseISO(c.follow_up_at), "MMM d")}
              </span>
            ) : null;
            return (
              <div className={`overflow-hidden rounded-lg border border-border/60 bg-card/70 paper ${closed ? "opacity-60" : ""}`}>
                <ListItem
                  id={c.id}
                  leading={leading}
                  title={c.contact_name}
                  meta={meta}
                  selectMode={selectMode}
                  selected={selected.has(c.id)}
                  onSelectChange={(v) => toggleSelect(c.id, v)}
                  onLongPress={() => { setSelectMode(true); toggleSelect(c.id, true); }}
                  trailing={<>{agentBadge}{trailing}</>}
                  menu={
                    <>
                      <DropdownMenuItem onSelect={() => setEditing({
                        id: c.id,
                        contact_name: c.contact_name,
                        phone: c.phone ?? "",
                        purpose: c.purpose ?? "",
                        scheduled_at: fromIso(c.scheduled_at),
                        status: (c.status as Status) ?? "pending",
                        disposition: c.disposition ?? "",
                        follow_up_at: fromIso(c.follow_up_at),
                        notes: c.notes ?? "",
                        is_private: !!c.is_private,
                      })}>
                        <Pencil className="h-4 w-4 mr-2" />Edit
                      </DropdownMenuItem>
                      {c.phone && (
                        <DropdownMenuItem asChild>
                          <a href={`tel:${c.phone}`}>
                            <Phone className="h-4 w-4 mr-2" />Call {c.phone}
                          </a>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Disposition
                      </DropdownMenuLabel>
                      <DropdownMenuRadioGroup
                        value={c.status}
                        onValueChange={(v) => quickStatus.mutate({ row: c, status: v as Status })}
                      >
                        {(Object.keys(STATUS_LABELS) as Status[]).map((s) => (
                          <DropdownMenuRadioItem key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => deleteOne(c)} className="text-destructive focus:text-destructive">
                        <Trash2 className="h-4 w-4 mr-2" />Delete
                      </DropdownMenuItem>
                    </>
                  }
                />
                {((c as any).voicemail_transcript || (c as any).transcript) && (
                  <details className="border-t border-border/60 px-3 py-2 text-xs">
                    <summary className="cursor-pointer text-muted-foreground">
                      {(c as any).voicemail_transcript ? "Voicemail transcript" : "Call transcript"}
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap break-words text-foreground/80">
                      {(c as any).voicemail_transcript || (c as any).transcript}
                    </p>
                  </details>
                )}
              </div>
            );
          }}
        />
      )}

      <BulkBar
        count={selected.size}
        onClear={() => { setSelected(new Set()); setSelectMode(false); }}
        onDelete={async () => {
          const ok = await confirm({
            title: `Delete ${selected.size} call${selected.size === 1 ? "" : "s"}?`,
            confirmLabel: "Delete", destructive: true,
          });
          if (ok) removeMany.mutate([...selected]);
        }}
      />

      <Button
        onClick={() => setEditing(emptyDraft(defaultPrivate))}
        className="fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full shadow-lg md:hidden"
        size="icon"
        aria-label="New call"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Plus className="h-5 w-5" />
      </Button>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit call" : "New call"}</DialogTitle></DialogHeader>
          {editing && <CallForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function CallForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const canSave = d.contact_name.trim().length > 0;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSave) onSave(d); }}
      className="space-y-3"
    >
      <div>
        <Label htmlFor="call-name">Contact</Label>
        <Input id="call-name" value={d.contact_name} onChange={(e) => setD({ ...d, contact_name: e.target.value })} className="h-11" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="call-phone">Phone</Label>
          <Input id="call-phone" inputMode="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} className="h-11" />
        </div>
        <div>
          <Label>Status</Label>
          <Select value={d.status} onValueChange={(v) => setD({ ...d, status: v as Status })}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_LABELS) as Status[]).map((s) => (
                <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="call-purpose">Purpose</Label>
        <Input id="call-purpose" value={d.purpose} onChange={(e) => setD({ ...d, purpose: e.target.value })} className="h-11" placeholder="Why are you calling?" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="call-sched">Scheduled</Label>
          <Input id="call-sched" type="datetime-local" value={d.scheduled_at} onChange={(e) => setD({ ...d, scheduled_at: e.target.value })} className="h-11" />
        </div>
        <div>
          <Label htmlFor="call-followup">Follow-up</Label>
          <Input id="call-followup" type="datetime-local" value={d.follow_up_at} onChange={(e) => setD({ ...d, follow_up_at: e.target.value })} className="h-11" />
        </div>
      </div>
      <div>
        <Label htmlFor="call-disposition">Disposition / notes</Label>
        <Textarea
          id="call-disposition"
          value={d.disposition}
          onChange={(e) => setD({ ...d, disposition: e.target.value })}
          placeholder="What happened on the call?"
          rows={4}
        />
      </div>
      <div>
        <Label htmlFor="call-notes">Additional notes</Label>
        <Textarea
          id="call-notes"
          value={d.notes}
          onChange={(e) => setD({ ...d, notes: e.target.value })}
          placeholder="Account numbers, reference details, next steps…"
          rows={3}
        />
      </div>
      <VaultToggle
        idSuffix="call"
        value={d.is_private}
        onChange={(v) => setD({ ...d, is_private: v })}
      />
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={!canSave}>Save</Button>
      </DialogFooter>
    </form>
  );
}