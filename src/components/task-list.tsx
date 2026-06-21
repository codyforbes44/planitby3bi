import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listTasks, upsertTask, toggleTask, deleteTask, bulkDelete } from "@/lib/data.functions";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { DueBadge } from "@/components/due-badge";
import { RECURRENCE_OPTIONS, type Recurrence } from "@/lib/recurrence";

type Area = "house" | "business" | "todo";
type Draft = { id?: string; title: string; due_date: string; project: string; recurrence: Recurrence };
function emptyDraft(): Draft { return { title: "", due_date: "", project: "", recurrence: "none" }; }

export function TaskList({ area }: { area: Area }) {
  const qc = useQueryClient();
  const list = useServerFn(listTasks);
  const upsert = useServerFn(upsertTask);
  const toggle = useServerFn(toggleTask);
  const del = useServerFn(deleteTask);
  const bulk = useServerFn(bulkDelete);
  const key = ["tasks", area];

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { area } }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: key });

  const flip = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => toggle({ data: v }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: invalidate,
  });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "tasks", ids } }),
    onSuccess: () => { invalidate(); setSelected(new Set()); },
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await upsert({ data: {
        id: d.id, title: d.title, area,
        due_date: d.due_date || null,
        project: d.project || null,
        recurrence: d.recurrence,
      } });
    },
    onSuccess: () => { invalidate(); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("open");
  const [sort, setSort] = useState("created");

  const filtered = useMemo(() => {
    let arr = tasks
      .filter((t) => status === "all" ? true : status === "open" ? !t.done : t.done)
      .filter((t) => q ? t.title.toLowerCase().includes(q.toLowerCase()) : true);
    if (sort === "due") arr = [...arr].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    else if (sort === "alpha") arr = [...arr].sort((a, b) => a.title.localeCompare(b.title));
    else arr = [...arr].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
    return arr;
  }, [tasks, status, q, sort]);

  return (
    <div className="space-y-2">
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing(emptyDraft())} className="gap-2"><Plus className="h-4 w-4" />New task</Button>
      </div>

      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "created", label: "created" },
          { value: "due", label: "due date" },
          { value: "alpha", label: "alphabetical" },
        ]}
        status={status} onStatus={setStatus}
        statusOptions={[{ value: "open", label: "Open" }, { value: "done", label: "Done" }, { value: "all", label: "All" }]}
      />

      {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

      <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card/70 paper">
        {filtered.length === 0 && !isLoading && (
          <li className="p-6 text-center text-sm text-muted-foreground italic">Nothing here.</li>
        )}
        {filtered.map((t) => (
          <li key={t.id} className="group flex items-center gap-3 px-3 py-3">
            <Checkbox
              checked={selected.has(t.id)}
              onCheckedChange={(v) => {
                const next = new Set(selected);
                v ? next.add(t.id) : next.delete(t.id);
                setSelected(next);
              }}
              aria-label="Select"
            />
            <Checkbox
              checked={t.done}
              onCheckedChange={(c) => flip.mutate({ id: t.id, done: Boolean(c) })}
              aria-label="Done"
            />
            <span className={`flex-1 text-sm ${t.done ? "line-through text-muted-foreground" : "text-foreground"}`}>
              {t.title}
              {t.project && <span className="ml-2 text-xs text-muted-foreground">· {t.project}</span>}
            </span>
            <DueBadge date={t.due_date} />
            {t.recurrence && t.recurrence !== "none" && (
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{t.recurrence}</span>
            )}
            <button
              onClick={() => setEditing({
                id: t.id, title: t.title, due_date: t.due_date ?? "",
                project: t.project ?? "", recurrence: (t.recurrence as Recurrence) ?? "none",
              })}
              className="text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100 transition"
              aria-label="Edit"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              onClick={() => { if (confirm(`Delete "${t.title}"?`)) remove.mutate(t.id); }}
              className="text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100 transition"
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>

      <BulkBar
        count={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={() => { if (confirm(`Delete ${selected.size}?`)) removeMany.mutate([...selected]); }}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          {editing && <TaskForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TaskForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  return (
    <>
      <div className="space-y-3">
        <div>
          <Label>Title</Label>
          <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} autoFocus />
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
        <div>
          <Label>Project / tag</Label>
          <Input value={d.project} onChange={(e) => setD({ ...d, project: e.target.value })} placeholder="optional" />
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button disabled={!d.title.trim()} onClick={() => onSave({ ...d, title: d.title.trim() })}>Save</Button>
      </DialogFooter>
    </>
  );
}