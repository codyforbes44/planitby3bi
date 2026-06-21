import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPriorities, createPriority, updatePriority, deletePriority } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Star, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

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
  const [draft, setDraft] = useState("");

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
            <button onClick={() => remove.mutate(p.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>
    </PageShell>
  );
}