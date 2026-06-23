import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listPriorities, createPriority, updatePriority, deletePriority,
  bulkDelete, reorderPriorities, restoreItem,
} from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Star, Trash2, Plus, Pencil, GripVertical, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { RECURRENCE_OPTIONS, type Recurrence } from "@/lib/recurrence";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { ListItem } from "@/components/list-item";
import { RangeFilterBar, useRangeFilter } from "@/components/range-filter-bar";
import { inRange } from "@/lib/date-range";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { DueBadge } from "@/components/due-badge";
import { useConfirm } from "@/components/confirm-dialog";
import {
  DndContext, PointerSensor, KeyboardSensor, useSensor, useSensors, closestCenter, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, useSortable, verticalListSortingStrategy, arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";

export const Route = createFileRoute("/_authenticated/priorities")({
  head: () => ({ meta: [{ title: "Priorities — plan.It" }] }),
  component: PageRoute,
});

type Draft = {
  id?: string;
  title: string;
  note: string;
  due_date: string;
  recurrence: Recurrence;
  is_private: boolean;
};

function emptyDraft(isPrivate = false): Draft {
  return { title: "", note: "", due_date: "", recurrence: "none", is_private: isPrivate };
}

function PageRoute() {
  return <PrioritiesView />;
}

export function PrioritiesView() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const baseKey = ["priorities", scope] as const;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listPriorities);
  const create = useServerFn(createPriority);
  const update = useServerFn(updatePriority);
  const del = useServerFn(deletePriority);
  const bulk = useServerFn(bulkDelete);
  const reorder = useServerFn(reorderPriorities);
  const restore = useServerFn(restoreItem);

  const { data: items = [], isLoading } = useQuery({
    queryKey: baseKey, queryFn: () => list({ data: { private: isVault } }),
  });
  const inv = () => qc.invalidateQueries({ queryKey: baseKey });

  const flip = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => update({ data: v }),
    onMutate: async (v) => {
      qc.setQueryData<any[]>(baseKey as unknown as readonly unknown[], (prev = []) =>
        prev.map((p) => (p.id === v.id ? { ...p, done: v.done } : p)),
      );
    },
    onSuccess: inv,
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: (_r, id) => {
      inv();
      qc.invalidateQueries({ queryKey: ["trash"] });
      toast("Priority moved to Trash", {
        action: {
          label: "Undo",
          onClick: async () => {
            await restore({ data: { kind: "priorities", id } });
            inv();
            qc.invalidateQueries({ queryKey: ["trash"] });
          },
        },
      });
    },
  });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "priorities", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); setSelectMode(false); },
  });
  const reorderM = useMutation({
    mutationFn: (ids: string[]) => reorder({ data: { ids } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft & { id?: string }) => {
      if (d.id) {
        await update({ data: { id: d.id, title: d.title, note: d.note || null, due_date: d.due_date || null, recurrence: d.recurrence, is_private: d.is_private } });
      } else {
        await create({ data: { title: d.title, note: d.note || null, due_date: d.due_date || null, recurrence: d.recurrence, is_private: d.is_private } });
      }
    },
    onSuccess: () => {
      inv();
      // Item may have crossed scope boundary — invalidate the other view too.
      qc.invalidateQueries({ queryKey: ["priorities"] });
      qc.invalidateQueries({ queryKey: ["vault-items"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setEditing(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("open");
  const [sort, setSort] = useState("position");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const range = useRangeFilter();

  const filtered = useMemo(() => {
    const arr = items
      .filter((p) => status === "all" ? true : status === "open" ? !p.done : p.done)
      .filter((p) => q ? p.title.toLowerCase().includes(q.toLowerCase()) : true)
      .filter((p) => inRange(p.due_date, range.resolved));
    if (sort === "alpha") arr.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "created") arr.sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
    else if (sort === "due") arr.sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    else arr.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    return arr;
  }, [items, q, status, sort, range.resolved]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const canReorder = reorderMode && sort === "position" && status === "open";

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id || !canReorder) return;
    const ids = filtered.map((p) => p.id);
    const oldIdx = ids.indexOf(String(e.active.id));
    const newIdx = ids.indexOf(String(e.over.id));
    const next = arrayMove(ids, oldIdx, newIdx);
    qc.setQueryData(["priorities"], (prev: any[] = []) => {
      const byId = new Map(prev.map((p) => [p.id, p]));
      return next.map((id, i) => ({ ...byId.get(id), position: i }))
        .concat(prev.filter((p) => !next.includes(p.id)));
    });
    reorderM.mutate(next);
  }

  function toggleSelect(id: string, v: boolean) {
    const next = new Set(selected);
    if (v) next.add(id); else next.delete(id);
    setSelected(next);
    if (next.size === 0) setSelectMode(false);
  }

  async function deleteOne(p: any) {
    const ok = await confirm({
      title: `Delete "${p.title}"?`,
      description: "This priority will be permanently removed.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (ok) remove.mutate(p.id);
  }

  const openCount = items.filter((p) => !p.done).length;
  const doneCount = items.length - openCount;

  return (
    <PageShell
      title="Priorities"
      subtitle="The few things that matter most right now."
      action={isVault ? null :
        <Button
          onClick={() => setEditing(emptyDraft(defaultPrivate))}
          size="icon"
          className="h-10 w-10 md:hidden"
          aria-label="New priority"
        >
          <Plus className="h-4 w-4" />
        </Button>
      }
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{openCount} open · {doneCount} done</p>
        <div className="flex items-center gap-2">
          <Toggle
            pressed={reorderMode}
            onPressedChange={setReorderMode}
            size="sm"
            aria-label="Reorder mode"
            disabled={sort !== "position" || status !== "open"}
          >
            <ArrowUpDown className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline">Reorder</span>
          </Toggle>
          <Button
            onClick={() => setEditing(emptyDraft(defaultPrivate))}
            className="hidden h-10 gap-2 md:inline-flex"
          >
            <Plus className="h-4 w-4" />New
          </Button>
        </div>
      </div>

      <RangeFilterBar value={range.value} onChange={range.setValue} count={filtered.length} />

      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "position", label: "manual" },
          { value: "due", label: "due date" },
          { value: "alpha", label: "alphabetical" },
          { value: "created", label: "created" },
        ]}
        status={status} onStatus={setStatus}
        statusOptions={[
          { value: "open", label: "Open" },
          { value: "done", label: "Done" },
          { value: "all", label: "All" },
        ]}
      />

      {selectMode && (
        <div className="mb-2 flex items-center justify-between rounded-md bg-muted/60 px-3 py-2 text-xs">
          <span>Select mode · tap rows to toggle</span>
          <Button variant="ghost" size="sm" onClick={() => { setSelectMode(false); setSelected(new Set()); }}>
            Done
          </Button>
        </div>
      )}

      {isLoading ? (
        <ListSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Star className="h-5 w-5" />}
          title={q ? "No matches" : "Nothing here yet"}
          description={q ? "Try a different search." : "Add the few things that matter most right now."}
          action={!q ? (
            <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="gap-2">
              <Plus className="h-4 w-4" />New priority
            </Button>
          ) : undefined}
        />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={filtered.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ol className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70 paper">
              {filtered.map((p, idx) => (
                <PriorityRow
                  key={p.id}
                  p={p}
                  idx={idx}
                  selectMode={selectMode}
                  selected={selected.has(p.id)}
                  onSelectChange={(v) => toggleSelect(p.id, v)}
                  onToggleDone={() => flip.mutate({ id: p.id, done: !p.done })}
                  onLongPress={() => { setSelectMode(true); toggleSelect(p.id, true); }}
                  onEdit={() => setEditing({
                    id: p.id, title: p.title, note: p.note ?? "",
                    due_date: p.due_date ?? "", recurrence: (p.recurrence as Recurrence) ?? "none",
                    is_private: !!p.is_private,
                  })}
                  onDelete={() => deleteOne(p)}
                  reorderMode={canReorder}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      <BulkBar
        count={selected.size}
        onClear={() => { setSelected(new Set()); setSelectMode(false); }}
        onDelete={async () => {
          const ok = await confirm({
            title: `Delete ${selected.size} priorit${selected.size === 1 ? "y" : "ies"}?`,
            description: "These items will be permanently removed.",
            confirmLabel: "Delete",
            destructive: true,
          });
          if (ok) removeMany.mutate([...selected]);
        }}
      />

      {/* Mobile FAB */}
      <Button
        onClick={() => setEditing(emptyDraft(defaultPrivate))}
        className="fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full shadow-lg md:hidden"
        size="icon"
        aria-label="New priority"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Plus className="h-5 w-5" />
      </Button>

      <EditDialog editing={editing} onClose={() => setEditing(null)} onSave={(d) => save.mutate(d)} />
    </PageShell>
  );
}

function PriorityRow({
  p, idx, selectMode, selected, onSelectChange, onToggleDone, onLongPress,
  onEdit, onDelete, reorderMode,
}: {
  p: any; idx: number;
  selectMode: boolean; selected: boolean;
  onSelectChange: (v: boolean) => void;
  onToggleDone: () => void;
  onLongPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  reorderMode: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const leading = (
    <span className={`flex h-6 w-6 items-center justify-center rounded-full font-serif text-xs ${
      p.done ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
    }`}>
      {idx + 1}
    </span>
  );

  const meta = (
    <>
      {p.note && <span className="truncate max-w-[24ch]">{p.note}</span>}
      <DueBadge date={p.due_date} />
      {p.recurrence && p.recurrence !== "none" && (
        <span className="uppercase tracking-wider">{p.recurrence}</span>
      )}
    </>
  );

  return (
    <li ref={setNodeRef} style={style} className={selectMode && selected ? "bg-primary/5" : ""}>
      <div className="flex items-stretch">
        {reorderMode && (
          <button
            {...attributes} {...listeners}
            className="flex w-10 shrink-0 items-center justify-center text-muted-foreground/70 hover:text-foreground cursor-grab touch-none"
            aria-label="Drag to reorder"
          >
            <GripVertical className="h-5 w-5" />
          </button>
        )}
        <div className="flex-1">
          <ListItem
            id={p.id}
            leading={leading}
            title={p.title}
            meta={meta}
            done={p.done}
            selectMode={selectMode}
            selected={selected}
            onSelectChange={onSelectChange}
            onActivate={reorderMode ? undefined : onToggleDone}
            onLongPress={onLongPress}
            menu={
              <>
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil className="h-4 w-4 mr-2" />Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
                  <Trash2 className="h-4 w-4 mr-2" />Delete
                </DropdownMenuItem>
              </>
            }
          />
        </div>
      </div>
    </li>
  );
}

function EditDialog({
  editing, onClose, onSave,
}: { editing: Draft | null; onClose: () => void; onSave: (d: Draft) => void }) {
  return (
    <Dialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing?.id ? "Edit priority" : "New priority"}</DialogTitle>
        </DialogHeader>
        {editing && <DialogBody initial={editing} onSave={onSave} onCancel={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function DialogBody({
  initial, onSave, onCancel,
}: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const canSave = d.title.trim().length > 0;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSave) onSave({ ...d, title: d.title.trim() }); }}
      className="space-y-3"
    >
      <div>
        <Label htmlFor="prio-title">Title</Label>
        <Input
          id="prio-title"
          value={d.title}
          onChange={(e) => setD({ ...d, title: e.target.value })}
          className="h-11"
        />
      </div>
      <div>
        <Label htmlFor="prio-note">Note</Label>
        <Textarea
          id="prio-note"
          value={d.note}
          onChange={(e) => setD({ ...d, note: e.target.value })}
          rows={3}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="prio-due">Due date</Label>
          <Input
            id="prio-due"
            type="date"
            value={d.due_date}
            onChange={(e) => setD({ ...d, due_date: e.target.value })}
            className="h-11"
          />
        </div>
        <div>
          <Label>Recurrence</Label>
          <Select value={d.recurrence} onValueChange={(v) => setD({ ...d, recurrence: v as Recurrence })}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {RECURRENCE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <VaultToggle
        idSuffix="priority"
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