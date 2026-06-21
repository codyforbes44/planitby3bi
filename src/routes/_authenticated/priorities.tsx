import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPriorities, createPriority, updatePriority, deletePriority } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Star, Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/priorities")({
  head: () => ({ meta: [{ title: "Priorities — Atelier" }] }),
  component: Page,
});

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listPriorities);
  const create = useServerFn(createPriority);
  const update = useServerFn(updatePriority);
  const del = useServerFn(deletePriority);

  const { data: items = [] } = useQuery({ queryKey: ["priorities"], queryFn: () => list({}) });
  const inv = () => qc.invalidateQueries({ queryKey: ["priorities"] });

  const add = useMutation({
    mutationFn: (title: string) => create({ data: { title } }),
    onSuccess: inv,
    onError: (e) => toast.error(e.message),
  });
  const flip = useMutation({ mutationFn: (v: { id: string; done: boolean }) => update({ data: v }), onSuccess: inv });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const save = useMutation({
    mutationFn: (v: { id: string; title: string; note: string | null }) => update({ data: v }),
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e) => toast.error(e.message),
  });
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; title: string; note: string } | null>(null);

  return (
    <PageShell title="Priorities" subtitle="The few things that matter most right now.">
      <form
        onSubmit={(e) => { e.preventDefault(); const t = draft.trim(); if (!t) return; add.mutate(t); setDraft(""); }}
        className="mb-4 flex gap-2"
      >
        <Input placeholder="Add a priority…" value={draft} onChange={(e) => setDraft(e.target.value)} className="bg-card" />
        <Button type="submit" size="icon" disabled={!draft.trim()}><Plus className="h-4 w-4" /></Button>
      </form>

      <ol className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card/70 paper">
        {items.length === 0 && (
          <li className="p-6 text-center text-sm italic text-muted-foreground">Add your first priority.</li>
        )}
        {items.map((p, idx) => (
          <li key={p.id} className="group flex items-center gap-3 px-4 py-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary font-serif">
              {p.done ? <Checkbox checked onCheckedChange={(c) => flip.mutate({ id: p.id, done: Boolean(c) })} /> : (idx + 1)}
            </div>
            <Star className={`h-4 w-4 ${p.done ? "text-muted-foreground/40" : "text-primary"}`} />
            <span className={`flex-1 text-base ${p.done ? "line-through text-muted-foreground" : ""}`}>{p.title}</span>
            {!p.done && (
              <Checkbox
                checked={false}
                onCheckedChange={(c) => flip.mutate({ id: p.id, done: Boolean(c) })}
                aria-label="Mark done"
              />
            )}
            <button
              onClick={() => setEditing({ id: p.id, title: p.title, note: p.note ?? "" })}
              className="text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100"
              aria-label="Edit"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              onClick={() => { if (confirm(`Delete "${p.title}"?`)) remove.mutate(p.id); }}
              className="text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100"
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit priority</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Title</Label>
                <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </div>
              <div>
                <Label>Note</Label>
                <Textarea value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} rows={3} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={!editing?.title.trim()}
              onClick={() => editing && save.mutate({ id: editing.id, title: editing.title.trim(), note: editing.note.trim() || null })}
            >Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}