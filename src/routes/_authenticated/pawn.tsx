import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPawn, upsertPawn, deletePawn, bulkDelete } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Coins, Trash2, Plus, Pencil } from "lucide-react";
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
import { RangeFilterBar, useRangeFilter } from "@/components/range-filter-bar";
import { inRange } from "@/lib/date-range";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { DueBadge } from "@/components/due-badge";
import { useConfirm } from "@/components/confirm-dialog";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";

export const Route = createFileRoute("/_authenticated/pawn")({
  head: () => ({ meta: [{ title: "One Off's — plan.It" }] }),
  component: () => <PawnView />,
});

type Status = "active" | "redeemed" | "forfeited";
type Draft = { id?: string; item: string; amount: string; deadline: string; status: Status; is_private: boolean };
function emptyDraft(isPrivate = false): Draft { return { item: "", amount: "", deadline: "", status: "active", is_private: isPrivate }; }

export function PawnView() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const baseKey = ["pawn", scope] as const;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listPawn);
  const up = useServerFn(upsertPawn);
  const del = useServerFn(deletePawn);
  const bulk = useServerFn(bulkDelete);

  const { data: items = [], isLoading } = useQuery({ queryKey: baseKey, queryFn: () => list({ data: { private: isVault } }) });
  const inv = () => qc.invalidateQueries({ queryKey: baseKey });

  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "pawn_items", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); setSelectMode(false); },
  });
  const quickStatus = useMutation({
    mutationFn: (v: { row: any; status: Status }) =>
      up({ data: { id: v.row.id, item: v.row.item, amount: Number(v.row.amount), deadline: v.row.deadline, status: v.status } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await up({ data: {
        id: d.id, item: d.item, amount: Number(d.amount),
        deadline: d.deadline || null, status: d.status, is_private: d.is_private,
      } });
    },
    onSuccess: () => {
      inv();
      qc.invalidateQueries({ queryKey: ["pawn"] });
      qc.invalidateQueries({ queryKey: ["vault-items"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setEditing(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [sort, setSort] = useState("deadline");
  const range = useRangeFilter();

  const filtered = useMemo(() => {
    let arr = items
      .filter((p) => status === "all" ? true : p.status === status)
      .filter((p) => q ? p.item.toLowerCase().includes(q.toLowerCase()) : true)
      .filter((p) => inRange(p.deadline, range.resolved));
    if (sort === "amount") arr = [...arr].sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sort === "item") arr = [...arr].sort((a, b) => a.item.localeCompare(b.item));
    else arr = [...arr].sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
    return arr;
  }, [items, status, q, sort, range.resolved]);

  const toggleSelect = useCallback((id: string, v: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (v) next.add(id); else next.delete(id);
      if (next.size === 0) setSelectMode(false);
      return next;
    });
  }, []);

  async function deleteOne(p: any) {
    const ok = await confirm({
      title: `Delete "${p.item}"?`,
      confirmLabel: "Delete", destructive: true,
    });
    if (ok) remove.mutate(p.id);
  }

  return (
    <PageShell
      title="One Off's"
      subtitle="Items to redeem before their deadline."
      action={
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} size="icon" className="h-10 w-10 md:hidden" aria-label="New one off item">
          <Plus className="h-4 w-4" />
        </Button>
      }
    >
      <div className="mb-3 flex justify-end">
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="hidden h-10 gap-2 md:inline-flex">
          <Plus className="h-4 w-4" />New
        </Button>
      </div>

      <RangeFilterBar value={range.value} onChange={range.setValue} count={filtered.length} />

      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "deadline", label: "deadline" },
          { value: "amount", label: "amount" },
          { value: "item", label: "item" },
        ]}
        status={status} onStatus={setStatus}
        statusOptions={[
          { value: "active", label: "Active" },
          { value: "redeemed", label: "Redeemed" },
          { value: "forfeited", label: "Forfeited" },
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
          icon={<Coins className="h-5 w-5" />}
          title="Nothing here"
          description="Track one off items so you don't miss a redemption deadline."
          action={
            <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="gap-2">
              <Plus className="h-4 w-4" />New one off item
            </Button>
          }
        />
      ) : (
        <VirtualList
          items={filtered}
          ariaLabel="Pawn items"
          estimateSize={80}
          className="space-y-2"
          renderItem={(p) => {
            const inactive = p.status !== "active";
            const leading = (
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                inactive ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
              }`}>
                <Coins className="h-3.5 w-3.5" />
              </span>
            );
            const meta = (
              <>
                <span className="capitalize">{p.status}</span>
                {p.deadline && (
                  <span>{format(parseISO(p.deadline), "MMM d")}</span>
                )}
                {p.status === "active" && <DueBadge date={p.deadline} />}
              </>
            );
            return (
              <div className={`overflow-hidden rounded-lg border border-border/60 bg-card/70 paper ${inactive ? "opacity-60" : ""}`}>
                <ListItem
                  id={p.id}
                  leading={leading}
                  title={p.item}
                  meta={meta}
                  selectMode={selectMode}
                  selected={selected.has(p.id)}
                  onSelectChange={(v) => toggleSelect(p.id, v)}
                  onLongPress={() => { setSelectMode(true); toggleSelect(p.id, true); }}
                  trailing={<span className="font-serif text-base sm:text-lg">${Number(p.amount).toFixed(0)}</span>}
                  menu={
                    <>
                      <DropdownMenuItem onSelect={() => setEditing({
                        id: p.id, item: p.item, amount: String(p.amount),
                        deadline: p.deadline ?? "", status: (p.status as Status) ?? "active",
                        is_private: !!p.is_private,
                      })}>
                        <Pencil className="h-4 w-4 mr-2" />Edit
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Status
                      </DropdownMenuLabel>
                      <DropdownMenuRadioGroup
                        value={p.status}
                        onValueChange={(v) => quickStatus.mutate({ row: p, status: v as Status })}
                      >
                        <DropdownMenuRadioItem value="active">Active</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="redeemed">Redeemed</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="forfeited">Forfeited</DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => deleteOne(p)} className="text-destructive focus:text-destructive">
                        <Trash2 className="h-4 w-4 mr-2" />Delete
                      </DropdownMenuItem>
                    </>
                  }
                />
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
            title: `Delete ${selected.size} item${selected.size === 1 ? "" : "s"}?`,
            confirmLabel: "Delete", destructive: true,
          });
          if (ok) removeMany.mutate([...selected]);
        }}
      />

      <Button
        onClick={() => setEditing(emptyDraft(defaultPrivate))}
        className="fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full shadow-lg md:hidden"
        size="icon"
        aria-label="New pawn item"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Plus className="h-5 w-5" />
      </Button>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit pawn item" : "New pawn item"}</DialogTitle></DialogHeader>
          {editing && <PawnForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function PawnForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const canSave = d.item.trim().length > 0 && Number.isFinite(Number(d.amount));
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSave) onSave({ ...d, item: d.item.trim() }); }}
      className="space-y-3"
    >
      <div>
        <Label htmlFor="pawn-item">Item</Label>
        <Input id="pawn-item" value={d.item} onChange={(e) => setD({ ...d, item: e.target.value })} className="h-11" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="pawn-amt">Amount</Label>
          <Input id="pawn-amt" inputMode="decimal" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} className="h-11" />
        </div>
        <div>
          <Label htmlFor="pawn-dl">Deadline</Label>
          <Input id="pawn-dl" type="date" value={d.deadline} onChange={(e) => setD({ ...d, deadline: e.target.value })} className="h-11" />
        </div>
      </div>
      <div>
        <Label>Status</Label>
        <Select value={d.status} onValueChange={(v) => setD({ ...d, status: v as Status })}>
          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="redeemed">Redeemed</SelectItem>
            <SelectItem value="forfeited">Forfeited</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <VaultToggle
        idSuffix="pawn"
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