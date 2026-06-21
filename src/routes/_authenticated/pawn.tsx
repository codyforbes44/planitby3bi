import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPawn, upsertPawn, deletePawn } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/pawn")({
  head: () => ({ meta: [{ title: "Pawn — Atelier" }] }),
  component: Page,
});

function daysChip(deadline: string | null) {
  if (!deadline) return { label: "no date", tone: "muted" as const };
  const days = differenceInCalendarDays(parseISO(deadline), new Date());
  if (days < 0) return { label: `${-days}d overdue`, tone: "danger" as const };
  if (days === 0) return { label: "today", tone: "danger" as const };
  if (days === 1) return { label: "tomorrow", tone: "warn" as const };
  if (days <= 7) return { label: `in ${days}d`, tone: "warn" as const };
  return { label: `in ${days}d`, tone: "muted" as const };
}

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listPawn);
  const up = useServerFn(upsertPawn);
  const del = useServerFn(deletePawn);

  const { data: items = [] } = useQuery({ queryKey: ["pawn"], queryFn: () => list({}) });
  const inv = () => qc.invalidateQueries({ queryKey: ["pawn"] });

  const add = useMutation({
    mutationFn: (v: { item: string; amount: number; deadline: string | null }) => up({ data: v }),
    onSuccess: inv, onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const markRedeemed = useMutation({
    mutationFn: (it: { id: string; item: string; amount: number }) =>
      up({ data: { id: it.id, item: it.item, amount: it.amount, status: "redeemed" } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: (v: { id: string; item: string; amount: number; deadline: string | null; status: "active" | "redeemed" | "forfeited" }) => up({ data: v }),
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e) => toast.error(e.message),
  });

  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [editing, setEditing] = useState<{ id: string; item: string; amount: string; deadline: string; status: "active" | "redeemed" | "forfeited" } | null>(null);

  return (
    <PageShell title="Pawn" subtitle="Items to redeem before their deadline.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const a = Number(amount);
          if (!item.trim() || !Number.isFinite(a)) return;
          add.mutate({ item: item.trim(), amount: a, deadline: deadline || null });
          setItem(""); setAmount(""); setDeadline("");
        }}
        className="mb-4 flex flex-wrap gap-2"
      >
        <Input placeholder="Item" value={item} onChange={(e) => setItem(e.target.value)} className="flex-1 min-w-[140px] bg-card" />
        <Input placeholder="$" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-24 bg-card" />
        <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-44 bg-card" />
        <Button type="submit" size="icon"><Plus className="h-4 w-4" /></Button>
      </form>

      <ul className="space-y-2">
        {items.length === 0 && <li className="rounded-lg border p-6 text-center text-sm italic text-muted-foreground paper bg-card/70">Nothing in pawn.</li>}
        {items.map((p) => {
          const chip = daysChip(p.deadline);
          const redeemed = p.status === "redeemed";
          return (
            <li key={p.id} className={`group flex items-center gap-3 rounded-lg border border-border/60 bg-card/70 px-4 py-3 paper ${redeemed ? "opacity-60" : ""}`}>
              <div className="flex-1">
                <div className="font-medium">{p.item} {redeemed && <span className="ml-2 text-xs uppercase text-muted-foreground">redeemed</span>}</div>
                <div className="text-xs text-muted-foreground">
                  {p.deadline ? format(parseISO(p.deadline), "MMM d") : "no deadline"}
                </div>
              </div>
              {!redeemed && (
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  chip.tone === "danger" ? "bg-destructive/15 text-destructive" :
                  chip.tone === "warn" ? "bg-primary/15 text-primary" :
                  "bg-muted text-muted-foreground"
                }`}>{chip.label}</span>
              )}
              <div className="font-serif text-lg w-16 text-right">${Number(p.amount).toFixed(0)}</div>
              {!redeemed && (
                <Button size="sm" variant="outline" onClick={() => markRedeemed.mutate({ id: p.id, item: p.item, amount: Number(p.amount) })}>
                  Redeem
                </Button>
              )}
              <button
                onClick={() => setEditing({
                  id: p.id, item: p.item, amount: String(p.amount),
                  deadline: p.deadline ?? "", status: (p.status as any) ?? "active",
                })}
                className="text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100"
                aria-label="Edit"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => { if (confirm(`Delete "${p.item}"?`)) remove.mutate(p.id); }}
                className="text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100"
                aria-label="Delete"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit pawn item</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Item</Label>
                <Input value={editing.item} onChange={(e) => setEditing({ ...editing, item: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount</Label>
                  <Input inputMode="decimal" value={editing.amount} onChange={(e) => setEditing({ ...editing, amount: e.target.value })} />
                </div>
                <div>
                  <Label>Deadline</Label>
                  <Input type="date" value={editing.deadline} onChange={(e) => setEditing({ ...editing, deadline: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={editing.status} onValueChange={(v) => setEditing({ ...editing, status: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="redeemed">Redeemed</SelectItem>
                    <SelectItem value="forfeited">Forfeited</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={!editing?.item.trim() || !editing || !Number.isFinite(Number(editing.amount))}
              onClick={() => editing && save.mutate({
                id: editing.id,
                item: editing.item.trim(),
                amount: Number(editing.amount),
                deadline: editing.deadline || null,
                status: editing.status,
              })}
            >Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}