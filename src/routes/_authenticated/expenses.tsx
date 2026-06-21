import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listExpenses, upsertExpense, togglePaid, deleteExpense, bulkDelete } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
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

export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => ({ meta: [{ title: "Expenses — Atelier" }] }),
  component: Page,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

const CATEGORIES = ["utility", "insurance", "loan", "subscription", "other"];

type Draft = {
  id?: string;
  name: string;
  amount: string;
  category: string;
  due_date: string;
  recurrence: Recurrence;
  paid: boolean;
};
function emptyDraft(): Draft { return { name: "", amount: "", category: "other", due_date: "", recurrence: "monthly", paid: false }; }

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listExpenses);
  const up = useServerFn(upsertExpense);
  const toggle = useServerFn(togglePaid);
  const del = useServerFn(deleteExpense);
  const bulk = useServerFn(bulkDelete);

  const { data: items = [] } = useQuery({ queryKey: ["expenses"], queryFn: () => list({}) });
  const inv = () => qc.invalidateQueries({ queryKey: ["expenses"] });

  const flip = useMutation({ mutationFn: (v: { id: string; paid: boolean }) => toggle({ data: v }), onSuccess: inv });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "expenses", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); },
  });
  const quickCat = useMutation({
    mutationFn: (v: { id: string; row: any; category: string }) =>
      up({ data: { id: v.id, name: v.row.name, amount: Number(v.row.amount), category: v.category } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await up({ data: {
        id: d.id,
        name: d.name,
        amount: Number(d.amount),
        category: d.category || null,
        due_date: d.due_date || null,
        recurrence: d.recurrence,
        paid: d.paid,
      } });
    },
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("due");
  const [cat, setCat] = useState("all");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");

  const filtered = useMemo(() => {
    let arr = items
      .filter((e) => status === "all" ? true : status === "unpaid" ? !e.paid : e.paid)
      .filter((e) => cat === "all" ? true : (e.category ?? "other") === cat)
      .filter((e) => q ? e.name.toLowerCase().includes(q.toLowerCase()) : true);
    const minN = Number(min); const maxN = Number(max);
    if (Number.isFinite(minN) && min !== "") arr = arr.filter((e) => Number(e.amount) >= minN);
    if (Number.isFinite(maxN) && max !== "") arr = arr.filter((e) => Number(e.amount) <= maxN);
    if (sort === "amount") arr = [...arr].sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sort === "name") arr = [...arr].sort((a, b) => a.name.localeCompare(b.name));
    else arr = [...arr].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    return arr;
  }, [items, status, cat, q, min, max, sort]);

  const total = filtered.reduce((s, e) => s + Number(e.amount), 0);
  const unpaid = filtered.filter((e) => !e.paid).reduce((s, e) => s + Number(e.amount), 0);

  return (
    <PageShell
      title="Expenses"
      subtitle="What goes out, every month."
      action={<Button onClick={() => setEditing(emptyDraft())} className="gap-2"><Plus className="h-4 w-4" />New</Button>}
    >
      <div className="mb-6 grid grid-cols-2 gap-4">
        <Stat label="Total shown" value={fmt(total)} />
        <Stat label="Still due" value={fmt(unpaid)} accent />
      </div>

      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "due", label: "due date" },
          { value: "amount", label: "amount" },
          { value: "name", label: "name" },
        ]}
        status={status} onStatus={setStatus}
        statusOptions={[{ value: "all", label: "All" }, { value: "unpaid", label: "Unpaid" }, { value: "paid", label: "Paid" }]}
        extras={
          <>
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger className="w-[140px] h-9 bg-card"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input value={min} onChange={(e) => setMin(e.target.value)} placeholder="min $" inputMode="decimal" className="w-20 h-9 bg-card" />
            <Input value={max} onChange={(e) => setMax(e.target.value)} placeholder="max $" inputMode="decimal" className="w-20 h-9 bg-card" />
          </>
        }
      />

      <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card/70 paper">
        {filtered.length === 0 && <li className="p-6 text-center text-sm italic text-muted-foreground">No matches.</li>}
        {filtered.map((e) => (
          <li key={e.id} className="group flex items-center gap-3 px-3 py-3">
            <Checkbox
              checked={selected.has(e.id)}
              onCheckedChange={(v) => {
                const next = new Set(selected);
                v ? next.add(e.id) : next.delete(e.id);
                setSelected(next);
              }}
              aria-label="Select"
            />
            <Checkbox checked={e.paid} onCheckedChange={(c) => flip.mutate({ id: e.id, paid: Boolean(c) })} aria-label="Paid" />
            <div className="flex-1 min-w-0">
              <div className={`text-sm truncate ${e.paid ? "line-through text-muted-foreground" : ""}`}>{e.name}</div>
              <div className="mt-0.5 flex items-center gap-2">
                <DueBadge date={e.due_date} />
                {e.recurrence && e.recurrence !== "none" && (
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{e.recurrence}</span>
                )}
              </div>
            </div>
            <Select value={e.category ?? "other"} onValueChange={(v) => quickCat.mutate({ id: e.id, row: e, category: v })}>
              <SelectTrigger className="h-7 w-[120px] text-xs bg-transparent border-dashed"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className={`font-serif text-lg w-20 text-right ${e.paid ? "text-muted-foreground" : "text-foreground"}`}>{fmt(Number(e.amount))}</div>
            <button
              onClick={() => setEditing({
                id: e.id, name: e.name, amount: String(e.amount),
                category: e.category ?? "other", due_date: e.due_date ?? "",
                recurrence: (e.recurrence as Recurrence) ?? "monthly", paid: e.paid,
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

      <BulkBar
        count={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={() => { if (confirm(`Delete ${selected.size}?`)) removeMany.mutate([...selected]); }}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? "Edit expense" : "New expense"}</DialogTitle></DialogHeader>
          {editing && <ExpenseForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function ExpenseForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  return (
    <>
      <div className="space-y-3">
        <div>
          <Label>Name</Label>
          <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Amount</Label>
            <Input inputMode="decimal" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} />
          </div>
          <div>
            <Label>Due date</Label>
            <Input type="date" value={d.due_date} onChange={(e) => setD({ ...d, due_date: e.target.value })} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Category</Label>
            <Select value={d.category} onValueChange={(v) => setD({ ...d, category: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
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
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={d.paid} onCheckedChange={(v) => setD({ ...d, paid: Boolean(v) })} /> Marked paid
        </label>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={!d.name.trim() || !Number.isFinite(Number(d.amount))}
          onClick={() => onSave({ ...d, name: d.name.trim() })}
        >Save</Button>
      </DialogFooter>
    </>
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