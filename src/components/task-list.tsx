import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listTasks, upsertTask, toggleTask, deleteTask, bulkDelete, restoreItem } from "@/lib/data.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, Pencil, ListChecks, Circle, Check } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { ListItem } from "@/components/list-item";
import { VirtualList } from "@/components/virtual-list";
import { RangeFilterBar, useRangeFilter } from "@/components/range-filter-bar";
import { inRange } from "@/lib/date-range";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { DueBadge } from "@/components/due-badge";
import { useConfirm } from "@/components/confirm-dialog";
import { RECURRENCE_OPTIONS, type Recurrence } from "@/lib/recurrence";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";

type Area = string;
type Draft = { id?: string; title: string; due_date: string; project: string; recurrence: Recurrence; is_private: boolean };
function emptyDraft(isPrivate = false): Draft { return { title: "", due_date: "", project: "", recurrence: "none", is_private: isPrivate }; }

export function TaskList({ area }: { area: Area }) {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listTasks);
  const upsert = useServerFn(upsertTask);
  const toggle = useServerFn(toggleTask);
  const del = useServerFn(deleteTask);
  const bulk = useServerFn(bulkDelete);
  const restore = useServerFn(restoreItem);
  const key = ["tasks", area, scope] as const;

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: key, queryFn: () => list({ data: { area, private: isVault } }),
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: key });

  const flip = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => toggle({ data: v }),
    onMutate: async (v) => {
      qc.setQueryData<any[]>(key as unknown as readonly unknown[], (prev = []) =>
        prev.map((t) => (t.id === v.id ? { ...t, done: v.done } : t)),
      );
    },
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: (_r, id) => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["trash"] });
      toast("Task moved to Trash", {
        action: {
          label: "Undo",
          onClick: async () => {
            await restore({ data: { kind: "tasks", id } });
            invalidate();
            qc.invalidateQueries({ queryKey: ["trash"] });
          },
        },
      });
    },
  });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "tasks", ids } }),
    onSuccess: () => { invalidate(); setSelected(new Set()); setSelectMode(false); },
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await upsert({ data: {
        id: d.id, title: d.title, area,
        due_date: d.due_date || null,
        project: d.project || null,
        recurrence: d.recurrence,
        is_private: d.is_private,
      } });
    },
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["tasks"] });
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
  const [status, setStatus] = useState("open");
  const [sort, setSort] = useState("created");
  const range = useRangeFilter();

  const filtered = useMemo(() => {
    let arr = tasks
      .filter((t) => status === "all" ? true : status === "open" ? !t.done : t.done)
      .filter((t) => q ? t.title.toLowerCase().includes(q.toLowerCase()) : true)
      .filter((t) => inRange(t.due_date, range.resolved));
    if (sort === "due") arr = [...arr].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    else if (sort === "alpha") arr = [...arr].sort((a, b) => a.title.localeCompare(b.title));
    else arr = [...arr].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
    return arr;
  }, [tasks, status, q, sort, range.resolved]);

  const toggleSelect = useCallback((id: string, v: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (v) next.add(id); else next.delete(id);
      if (next.size === 0) setSelectMode(false);
      return next;
    });
  }, []);

  async function deleteOne(t: any) {
    const ok = await confirm({
      title: `Delete "${t.title}"?`,
      confirmLabel: "Delete", destructive: true,
    });
    if (ok) remove.mutate(t.id);
  }

  const openCount = tasks.filter((t) => !t.done).length;

  return (
    <div className="space-y-2">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{openCount} open</p>
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="hidden h-10 gap-2 md:inline-flex">
          <Plus className="h-4 w-4" />New task
        </Button>
      </div>

      <RangeFilterBar value={range.value} onChange={range.setValue} count={filtered.length} />

      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "created", label: "created" },
          { value: "due", label: "due date" },
          { value: "alpha", label: "alphabetical" },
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
          <span>Select mode</span>
          <Button variant="ghost" size="sm" onClick={() => { setSelectMode(false); setSelected(new Set()); }}>Done</Button>
        </div>
      )}

      {isLoading ? (
        <ListSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-5 w-5" />}
          title={q ? "No matches" : "Nothing here yet"}
          description={q ? "Try a different search." : "Add a task to get started."}
          action={!q ? (
            <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="gap-2">
              <Plus className="h-4 w-4" />New task
            </Button>
          ) : undefined}
        />
      ) : (
        <VirtualList
          items={filtered}
          ariaLabel="Tasks"
          estimateSize={64}
          className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70 paper"
          renderItem={(t) => {
            const leading = t.done
              ? <Check className="h-5 w-5 text-primary" />
              : <Circle className="h-5 w-5 text-muted-foreground/50" />;
            const meta = (
              <>
                {t.project && <span>· {t.project}</span>}
                <DueBadge date={t.due_date} />
                {t.recurrence && t.recurrence !== "none" && (
                  <span className="uppercase tracking-wider">{t.recurrence}</span>
                )}
              </>
            );
            return (
              <ListItem
                id={t.id}
                leading={leading}
                title={t.title}
                meta={meta}
                done={t.done}
                selectMode={selectMode}
                selected={selected.has(t.id)}
                onSelectChange={(v) => toggleSelect(t.id, v)}
                onActivate={() => flip.mutate({ id: t.id, done: !t.done })}
                onLongPress={() => { setSelectMode(true); toggleSelect(t.id, true); }}
                menu={
                  <>
                    <DropdownMenuItem onSelect={() => setEditing({
                      id: t.id, title: t.title, due_date: t.due_date ?? "",
                      project: t.project ?? "", recurrence: (t.recurrence as Recurrence) ?? "none",
                      is_private: !!t.is_private,
                    })}>
                      <Pencil className="h-4 w-4 mr-2" />Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => deleteOne(t)} className="text-destructive focus:text-destructive">
                      <Trash2 className="h-4 w-4 mr-2" />Delete
                    </DropdownMenuItem>
                  </>
                }
              />
            );
          }}
        />
      )}

      <BulkBar
        count={selected.size}
        onClear={() => { setSelected(new Set()); setSelectMode(false); }}
        onDelete={async () => {
          const ok = await confirm({
            title: `Delete ${selected.size} task${selected.size === 1 ? "" : "s"}?`,
            confirmLabel: "Delete", destructive: true,
          });
          if (ok) removeMany.mutate([...selected]);
        }}
      />

      <Button
        onClick={() => setEditing(emptyDraft(defaultPrivate))}
        className="fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full shadow-lg md:hidden"
        size="icon"
        aria-label="New task"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Plus className="h-5 w-5" />
      </Button>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          {editing && <TaskForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TaskForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const canSave = d.title.trim().length > 0;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSave) onSave({ ...d, title: d.title.trim() }); }}
      className="space-y-3"
    >
      <div>
        <Label htmlFor="task-title">Title</Label>
        <Input id="task-title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className="h-11" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="task-due">Due date</Label>
          <Input id="task-due" type="date" value={d.due_date} onChange={(e) => setD({ ...d, due_date: e.target.value })} className="h-11" />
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
      <div>
        <Label htmlFor="task-proj">Project / tag</Label>
        <Input id="task-proj" value={d.project} onChange={(e) => setD({ ...d, project: e.target.value })} placeholder="optional" className="h-11" />
      </div>
      <VaultToggle
        idSuffix="task"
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
