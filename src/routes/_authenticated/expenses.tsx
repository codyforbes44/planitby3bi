import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listExpenses, upsertExpense, togglePaid, deleteExpense } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => ({ meta: [{ title: "Expenses — Atelier" }] }),
  component: Page,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listExpenses);
  const up = useServerFn(upsertExpense);
  const toggle = useServerFn(togglePaid);
  const del = useServerFn(deleteExpense);

  const { data: items = [] } = useQuery({ queryKey: ["expenses"], queryFn: () => list({}) });
  const inv = () => qc.invalidateQueries({ queryKey: ["expenses"] });

  const add = useMutation({
    mutationFn: (v: { name: string; amount: number }) => up({ data: v }),
    onSuccess: inv, onError: (e) => toast.error(e.message),
  });
  const flip = useMutation({ mutationFn: (v: { id: string; paid: boolean }) => toggle({ data: v }), onSuccess: inv });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const save = useMutation({
    mutationFn: (v: { id: string; name: string; amount: number; category: string | null; due_date: string | null }) => up({ data: v }),
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e) => toast.error(e.message),
  });

  const [name, setName] = useState("");
  const [amt, setAmt] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; amount: string; category: string; due_date: string } | null>(null);

  const total = items.reduce((s, e) => s + Number(e.amount), 0);
  const unpaid = items.filter((e) => !e.paid).reduce((s, e) => s + Number(e.amount), 0);

  return (
    <PageShell title="Expenses" subtitle="What goes out, every month.">
      <div className="mb-6 grid grid-cols-2 gap-4">
        <Stat label="Total monthly" value={fmt(total)} />
        <Stat label="Still due" value={fmt(unpaid)} accent />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim(); const a = Number(amt);
          if (!n || !Number.isFinite(a)) return;
          add.mutate({ name: n, amount: a });
          setName(""); setAmt("");
        }}
        className="mb-4 flex gap-2"
      >
        <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="bg-card" />
        <Input placeholder="Amount" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} className="w-32 bg-card" />
        <Button type="submit" size="icon" disabled={!name.trim() || !amt}><Plus className="h-4 w-4" /></Button>
      </form>

      <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card/70 paper">
        {items.length === 0 && <li className="p-6 text-center text-sm italic text-muted-foreground">No expenses yet.</li>}
        {items.map((e) => (
          <li key={e.id} className="group flex items-center gap-3 px-4 py-3">
            <Checkbox checked={e.paid} onCheckedChange={(c) => flip.mutate({ id: e.id, paid: Boolean(c) })} />
            <div className="flex-1">
              <div className={`text-sm ${e.paid ? "line-through text-muted-foreground" : ""}`}>{e.name}</div>
              {e.category && <div className="text-xs text-muted-foreground">{e.category}</div>}
            </div>
            <div className={`font-serif text-lg ${e.paid ? "text-muted-foreground" : "text-foreground"}`}>{fmt(Number(e.amount))}</div>
            <button
              onClick={() => setEditing({
                id: e.id, name: e.name, amount: String(e.amount),
                category: e.category ?? "", due_date: e.due_date ?? "",
              })}
              className="text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100"
              aria-label="Edit"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              onClick={() => { if (confirm(`Delete "${e.name}"?`)) remove.mutate(e.id); }}
              className="text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100"
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit expense</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Name</Label>
                <Input value={editing.name} onChange={(ev) => setEditing({ ...editing, name: ev.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount</Label>
                  <Input inputMode="decimal" value={editing.amount} onChange={(ev) => setEditing({ ...editing, amount: ev.target.value })} />
                </div>
                <div>
                  <Label>Due date</Label>
                  <Input type="date" value={editing.due_date} onChange={(ev) => setEditing({ ...editing, due_date: ev.target.value })} />
                </div>
              </div>
              <div>
                <Label>Category</Label>
                <Input value={editing.category} onChange={(ev) => setEditing({ ...editing, category: ev.target.value })} placeholder="utility, insurance…" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={!editing?.name.trim() || !editing || !Number.isFinite(Number(editing.amount))}
              onClick={() => editing && save.mutate({
                id: editing.id,
                name: editing.name.trim(),
                amount: Number(editing.amount),
                category: editing.category.trim() || null,
                due_date: editing.due_date || null,
              })}
            >Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 paper ${accent ? "border-primary/30 bg-primary/5" : "border-border/60 bg-card/70"}`}>
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`mt-1 font-serif text-3xl ${accent ? "text-primary" : ""}`}>{value}</div>
    </div>
  );
}