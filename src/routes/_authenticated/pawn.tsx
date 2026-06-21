import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPawn, upsertPawn, deletePawn, bulkDelete } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Trash2, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { DueBadge } from "@/components/due-badge";

export const Route = createFileRoute("/_authenticated/pawn")({
  head: () => ({ meta: [{ title: "Pawn — Atelier" }] }),
  component: Page,
});

type Status = "active" | "redeemed" | "forfeited";
type Draft = { id?: string; item: string; amount: string; deadline: string; status: Status };
function emptyDraft(): Draft { return { item: "", amount: "", deadline: "", status: "active" }; }

function Page() {
  const qc = useQueryClient();
  const list = useServerFn(listPawn);
  const up = useServerFn(upsertPawn);
  const del = useServerFn(deletePawn);
  const bulk = useServerFn(bulkDelete);

  const { data: items = [] } = useQuery({ queryKey: ["pawn"], queryFn: () => list({}) });
  const inv = () => qc.invalidateQueries({ queryKey: ["pawn"] });

  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "pawn_items", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); },
  });
  const quickStatus = useMutation({
    mutationFn: (v: { row: any; status: Status }) =>
      up({ data: { id: v.row.id, item: v.row.item, amount: Number(v.row.amount), deadline: v.row.deadline, status: v.status } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await up({ data: {
        id: d.id, item: d.item, amount: Number(d.amount),
        deadline: d.deadline || null, status: d.status,
      } });
    },
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [sort, setSort] = useState("deadline");

  const filtered = useMemo(() => {
    let arr = items
      .filter((p) => status === "all" ? true : p.status === status)
      .filter((p) => q ? p.item.toLowerCase().includes(q.toLowerCase()) : true);
    if (sort === "amount") arr = [...arr].sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sort === "item") arr = [...arr].sort((a, b) => a.item.localeCompare(b.item));
    else arr = [...arr].sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
    return arr;
  }, [items, status, q, sort]);

  return (
    <PageShell
      title="Pawn"
      subtitle="Items to redeem before their deadline."
      action={<Button onClick={() => setEditing(emptyDraft())} className="gap-2"><Plus className="h-4 w-4" />New</Button>}
    >
      <ListToolbar
        q={q} onQ={setQ}
        sort={sort} onSort={setSort}
        sortOptions={[
          { value: "deadline", label: "deadline" },
          { value: "amount", label: "amount" },
          { value: "item", label: "item" },
        ]}
        status={status} onStatus={setStatus}
        statusOptions={[
          { value: "active", label: "Active" },
          { value: "redeemed", label: "Redeemed" },
          { value: "forfeited", label: "Forfeited" },
          { value: "all", label: "All" },
        ]}
      />

      <ul className="space-y-2">
        {filtered.length === 0 && <li className="rounded-lg border p-6 text-center text-sm italic text-muted-foreground paper bg-card/70">Nothing here.</li>}
        {filtered.map((p) => {
          const inactive = p.status !== "active";
          return (
            <li key={p.id} className={`group flex items-center gap-3 rounded-lg border border-border/60 bg-card/70 px-3 py-3 paper ${inactive ? "opacity-60" : ""}`}>
              <Checkbox
                checked={selected.has(p.id)}
                onCheckedChange={(v) => {
                  const next = new Set(selected);
                  v ? next.add(p.id) : next.delete(p.id);
                  setSelected(next);
                }}
              />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{p.item}</div>
                <div className="text-xs text-muted-foreground">
                  {p.deadline ? format(parseISO(p.deadline), "MMM d") : "no deadline"}
                </div>
              </div>
              {p.status === "active" && <DueBadge date={p.deadline} />}
              <div className="font-serif text-lg w-16 text-right">${Number(p.amount).toFixed(0)}</div>
              <Select value={p.status} onValueChange={(v) => quickStatus.mutate({ row: p, status: v as Status })}>
                <SelectTrigger className="h-7 w-[110px] text-xs bg-transparent border-dashed"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="redeemed">Redeemed</SelectItem>
                  <SelectItem value="forfeited">Forfeited</SelectItem>
                </SelectContent>
              </Select>
              <button
                onClick={() => setEditing({
                  id: p.id, item: p.item, amount: String(p.amount),
                  deadline: p.deadline ?? "", status: (p.status as Status) ?? "active",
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

      <BulkBar
        count={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={() => { if (confirm(`Delete ${selected.size}?`)) removeMany.mutate([...selected]); }}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? "Edit pawn item" : "New pawn item"}</DialogTitle></DialogHeader>
          {editing && <PawnForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function PawnForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  return (
    <>
      <div className="space-y-3">
        <div>
          <Label>Item</Label>
          <Input value={d.item} onChange={(e) => setD({ ...d, item: e.target.value })} autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Amount</Label>
            <Input inputMode="decimal" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} />
          </div>
          <div>
            <Label>Deadline</Label>
            <Input type="date" value={d.deadline} onChange={(e) => setD({ ...d, deadline: e.target.value })} />
          </div>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={d.status} onValueChange={(v) => setD({ ...d, status: v as Status })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="redeemed">Redeemed</SelectItem>
              <SelectItem value="forfeited">Forfeited</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={!d.item.trim() || !Number.isFinite(Number(d.amount))}
          onClick={() => onSave({ ...d, item: d.item.trim() })}
        >Save</Button>
      </DialogFooter>
    </>
  );
}