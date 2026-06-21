import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listPriorities, createPriority, updatePriority, deletePriority,
  bulkDelete, reorderPriorities,
} from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Star, Trash2, Plus, Pencil, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RECURRENCE_OPTIONS, type Recurrence } from "@/lib/recurrence";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { DueBadge } from "@/components/due-badge";
import {
  DndContext, PointerSensor, useSensor, useSensors, closestCenter, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export const Route = createFileRoute("/_authenticated/priorities")({
  head: () => ({ meta: [{ title: "Priorities — Atelier" }] }),
  component: Page,
});

type Draft = {
  id?: string;
  title: string;
  note: string;
  due_date: string;
  recurrence: Recurrence;
};

function emptyDraft(): Draft {
  return { title: "", note: "", due_date: "", recurrence: "none" };
}

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listPriorities);
  const create = useServerFn(createPriority);
  const update = useServerFn(updatePriority);
  const del = useServerFn(deletePriority);
  const bulk = useServerFn(bulkDelete);
  const reorder = useServerFn(reorderPriorities);

  const { data: items = [] } = useQuery({ queryKey: ["priorities"], queryFn: () => list({}) });
  const inv = () => qc.invalidateQueries({ queryKey: ["priorities"] });

  const flip = useMutation({ mutationFn: (v: { id: string; done: boolean }) => update({ data: v }), onSuccess: inv });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "priorities", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); },
  });
  const reorderM = useMutation({
    mutationFn: (ids: string[]) => reorder({ data: { ids } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft & { id?: string }) => {
      if (d.id) {
        await update({ data: { id: d.id, title: d.title, note: d.note || null, due_date: d.due_date || null, recurrence: d.recurrence } });
      } else {
        await create({ data: { title: d.title, note: d.note || null, due_date: d.due_date || null, recurrence: d.recurrence } });
      }
    },
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("open");
  const [sort, setSort] = useState("position");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const arr = items
      .filter((p) => status === "all" ? true : status === "open" ? !p.done : p.done)
      .filter((p) => q ? p.title.toLowerCase().includes(q.toLowerCase()) : true);
    if (sort === "alpha") arr.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "created") arr.sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
    else if (sort === "due") arr.sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    else arr.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    return arr;
  }, [items, q, status, sort]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id || sort !== "position" || status !== "open") return;
    const ids = filtered.map((p) => p.id);
    const oldIdx = ids.indexOf(String(e.active.id));
    const newIdx = ids.indexOf(String(e.over.id));
    const next = arrayMove(ids, oldIdx, newIdx);
    // Optimistic
    qc.setQueryData(["priorities"], (prev: any[] = []) => {
      const byId = new Map(prev.map((p) => [p.id, p]));
      return next.map((id, i) => ({ ...byId.get(id), position: i }))
        .concat(prev.filter((p) => !next.includes(p.id)));
    });
    reorderM.mutate(next);
  }

  return (
    <PageShell
      title="Priorities"
      subtitle="The few things that matter most right now."
      action={
        <Button onClick={() => setEditing(emptyDraft())} className="gap-2"><Plus className="h-4 w-4" />New</Button>
      }
    >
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
        statusOptions={[{ value: "open", label: "Open" }, { value: "done", label: "Done" }, { value: "all", label: "All" }]}
      />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={filtered.map((p) => p.id)} strategy={verticalListSortingStrategy}>
          <ol className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card/70 paper">
            {filtered.length === 0 && (
              <li className="p-6 text-center text-sm italic text-muted-foreground">Nothing here.</li>
            )}
            {filtered.map((p, idx) => (
              <Row
                key={p.id}
                p={p}
                idx={idx}
                selected={selected.has(p.id)}
                onSelect={(v) => {
                  const next = new Set(selected);
                  v ? next.add(p.id) : next.delete(p.id);
                  setSelected(next);
                }}
                onToggleDone={(done) => flip.mutate({ id: p.id, done })}
                onEdit={() => setEditing({
                  id: p.id, title: p.title, note: p.note ?? "",
                  due_date: p.due_date ?? "", recurrence: (p.recurrence as Recurrence) ?? "none",
                })}
                onDelete={() => { if (confirm(`Delete "${p.title}"?`)) remove.mutate(p.id); }}
                draggable={sort === "position" && status === "open"}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      <BulkBar
        count={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={() => {
          if (confirm(`Delete ${selected.size} item(s)?`)) removeMany.mutate([...selected]);
        }}
      />

      <EditDialog
        editing={editing}
        onClose={() => setEditing(null)}
        onSave={(d) => save.mutate(d)}
      />
    </PageShell>
  );
}

type RowProps = {
  p: any;
  idx: number;
  selected: boolean;
  onSelect: (v: boolean) => void;
  onToggleDone: (v: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  draggable: boolean;
};

function Row({ p, idx, selected, onSelect, onToggleDone, onEdit, onDelete, draggable }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <li ref={setNodeRef} style={style} className="group flex items-center gap-2 px-3 py-3">
      <Checkbox checked={selected} onCheckedChange={(v) => onSelect(Boolean(v))} aria-label="Select" />
      {draggable ? (
        <button {...attributes} {...listeners} className="text-muted-foreground/60 hover:text-foreground cursor-grab" aria-label="Drag">
          <GripVertical className="h-4 w-4" />
        </button>
      ) : (
        <span className="w-4" />
      )}
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary font-serif text-sm">
        {idx + 1}
      </div>
      <Star className={`h-4 w-4 ${p.done ? "text-muted-foreground/40" : "text-primary"}`} />
      <span className={`flex-1 text-base ${p.done ? "line-through text-muted-foreground" : ""}`}>{p.title}</span>
      <DueBadge date={p.due_date} />
      {p.recurrence && p.recurrence !== "none" && (
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{p.recurrence}</span>
      )}
      <Checkbox
        checked={p.done}
        onCheckedChange={(c) => onToggleDone(Boolean(c))}
        aria-label="Mark done"
      />
      <button onClick={onEdit} className="text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100" aria-label="Edit">
        <Pencil className="h-4 w-4" />
      </button>
      <button onClick={onDelete} className="text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100" aria-label="Delete">
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

function EditDialog({
  editing, onClose, onSave,
}: { editing: Draft | null; onClose: () => void; onSave: (d: Draft) => void }) {
  const [d, setD] = useState<Draft | null>(editing);
  // sync when editing changes
  if (editing && (!d || d !== editing && d.id !== editing.id && d.title !== editing.title)) {
    // noop — controlled below
  }
  return (
    <Dialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing?.id ? "Edit priority" : "New priority"}</DialogTitle>
        </DialogHeader>
        {editing && (
          <DialogBody initial={editing} onSave={onSave} onCancel={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DialogBody({
  initial, onSave, onCancel,
}: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  return (
    <>
      <div className="space-y-3">
        <div>
          <Label>Title</Label>
          <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} autoFocus />
        </div>
        <div>
          <Label>Note</Label>
          <Textarea value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} rows={3} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Due date</Label>
            <Input type="date" value={d.due_date} onChange={(e) => setD({ ...d, due_date: e.target.value })} />
          </div>
          <div>
            <Label>Recurrence</Label>
            <Select value={d.recurrence} onValueChange={(v) => setD({ ...d, recurrence: v as Recurrence })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {RECURRENCE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button disabled={!d.title.trim()} onClick={() => onSave({ ...d, title: d.title.trim() })}>Save</Button>
      </DialogFooter>
    </>
  );
}