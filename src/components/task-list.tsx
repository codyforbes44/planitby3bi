import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listTasks, upsertTask, toggleTask, deleteTask } from "@/lib/data.functions";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

type Area = "house" | "business" | "todo";

export function TaskList({ area }: { area: Area }) {
  const qc = useQueryClient();
  const list = useServerFn(listTasks);
  const upsert = useServerFn(upsertTask);
  const toggle = useServerFn(toggleTask);
  const del = useServerFn(deleteTask);
  const key = ["tasks", area];

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { area } }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: key });

  const add = useMutation({
    mutationFn: (title: string) => upsert({ data: { title, area } }),
    onSuccess: invalidate,
    onError: (e) => toast.error(e.message),
  });
  const flip = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => toggle({ data: v }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: invalidate,
  });
  const save = useMutation({
    mutationFn: (v: { id: string; title: string; due_date: string | null }) =>
      upsert({ data: { id: v.id, title: v.title, area, due_date: v.due_date } }),
    onSuccess: () => { invalidate(); setEditing(null); },
    onError: (e) => toast.error(e.message),
  });

  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; title: string; due_date: string } | null>(null);

  return (
    <div className="space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const t = draft.trim();
          if (!t) return;
          add.mutate(t);
          setDraft("");
        }}
        className="flex gap-2 mb-4"
      >
        <Input
          placeholder="Add a task…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="bg-card"
        />
        <Button type="submit" size="icon" disabled={!draft.trim() || add.isPending}>
          <Plus className="h-4 w-4" />
        </Button>
      </form>

      {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

      <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card/70 paper">
        {tasks.length === 0 && !isLoading && (
          <li className="p-6 text-center text-sm text-muted-foreground italic">Nothing here yet.</li>
        )}
        {tasks.map((t) => (
          <li key={t.id} className="group flex items-center gap-3 px-4 py-3">
            <Checkbox
              checked={t.done}
              onCheckedChange={(c) => flip.mutate({ id: t.id, done: Boolean(c) })}
            />
            <span
              className={`flex-1 text-sm ${
                t.done ? "line-through text-muted-foreground" : "text-foreground"
              }`}
            >
              {t.title}
              {t.due_date && (
                <span className="ml-2 text-xs text-muted-foreground">· {t.due_date}</span>
              )}
            </span>
            <button
              onClick={() => setEditing({ id: t.id, title: t.title, due_date: t.due_date ?? "" })}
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

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit task</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Title</Label>
                <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </div>
              <div>
                <Label>Due date</Label>
                <Input type="date" value={editing.due_date} onChange={(e) => setEditing({ ...editing, due_date: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={!editing?.title.trim()}
              onClick={() => editing && save.mutate({ id: editing.id, title: editing.title.trim(), due_date: editing.due_date || null })}
            >Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}