import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listExpenses, upsertExpense, togglePaid, deleteExpense, bulkDelete, setReimbursementStage } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Receipt, Trash2, Plus, Pencil, Check, Circle, HandCoins } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ListToolbar, BulkBar } from "@/components/list-toolbar";
import { ReimbursementReportMenu } from "@/components/reimbursement-report-menu";
import { ListItem } from "@/components/list-item";
import { VirtualList } from "@/components/virtual-list";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { DueBadge } from "@/components/due-badge";
import { useConfirm } from "@/components/confirm-dialog";
import { RECURRENCE_OPTIONS, type Recurrence } from "@/lib/recurrence";
import { RangeFilterBar, useRangeFilter } from "@/components/range-filter-bar";
import { inRange } from "@/lib/date-range";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";
import { Switch } from "@/components/ui/switch";
import { format, parseISO } from "date-fns";

export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => ({ meta: [{ title: "Expenses — plan.It" }] }),
  component: () => <ExpensesView />,
});

const CATEGORIES = ["utility", "insurance", "loan", "subscription", "work", "other"];

function reimburseStage(e: any): "pending" | "submitted" | "reimbursed" | null {
  if (!e.reimbursable) return null;
  if (e.reimbursed_at) return "reimbursed";
  if (e.submitted_at) return "submitted";
  return "pending";
}

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

type Draft = {
  id?: string;
  name: string;
  amount: string;
  category: string;
  due_date: string;
  recurrence: Recurrence;
  paid: boolean;
  is_private: boolean;
  payment_account_name: string;
  payment_account_last4: string;
  reimbursable: boolean;
  reimburse_from: string;
};
function emptyDraft(isPrivate = false): Draft {
  return { name: "", amount: "", category: "other", due_date: "", recurrence: "monthly", paid: false, is_private: isPrivate, payment_account_name: "", payment_account_last4: "", reimbursable: false, reimburse_from: "" };
}

export function ExpensesView() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const [status, setStatus] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const view: "active" | "all" = showArchived ? "all" : "active";
  const baseKey = ["expenses", scope, view] as const;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listExpenses);
  const up = useServerFn(upsertExpense);
  const toggle = useServerFn(togglePaid);
  const del = useServerFn(deleteExpense);
  const bulk = useServerFn(bulkDelete);
  const stage = useServerFn(setReimbursementStage);

  const { data: items = [], isLoading } = useQuery({
    queryKey: baseKey,
    queryFn: () => list({ data: { private: isVault, view } }),
  });
  const inv = () => qc.invalidateQueries({ queryKey: baseKey });

  const flip = useMutation({
    mutationFn: (v: { id: string; paid: boolean }) => toggle({ data: v }),
    onMutate: async (v) => {
      qc.setQueryData<any[]>(baseKey as unknown as readonly unknown[], (prev = []) =>
        prev.map((e) => (e.id === v.id ? { ...e, paid: v.paid } : e)),
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const setStage = useMutation({
    mutationFn: (v: { id: string; stage: "pending" | "submitted" | "reimbursed" }) => stage({ data: v }),
    onSuccess: () => { inv(); qc.invalidateQueries({ queryKey: ["expenses"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulk({ data: { kind: "expenses", ids } }),
    onSuccess: () => { inv(); setSelected(new Set()); setSelectMode(false); },
  });
  const quickCat = useMutation({
    mutationFn: (v: { id: string; row: any; category: string }) =>
      up({ data: { id: v.id, name: v.row.name, amount: Number(v.row.amount), category: v.category } }),
    onSuccess: inv,
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await up({ data: {
        id: d.id, name: d.name, amount: Number(d.amount),
        category: d.category || null, due_date: d.due_date || null,
        recurrence: d.recurrence, paid: d.paid, is_private: d.is_private,
        payment_account_name: d.payment_account_name.trim() || null,
        payment_account_last4: d.payment_account_last4.trim() || null,
        reimbursable: d.reimbursable,
        reimburse_from: d.reimburse_from.trim() || null,
      } });
    },
    onSuccess: () => {
      inv();
      qc.invalidateQueries({ queryKey: ["expenses"] });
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
  const [sort, setSort] = useState("due");
  const [cat, setCat] = useState("all");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const range = useRangeFilter();

  const filtered = useMemo(() => {
    let arr = items
      .filter((e) =>
        status === "all" ? true
          : status === "unpaid" ? !e.paid
          : status === "paid" ? e.paid
          : status === "reimbursable" ? !!e.reimbursable
          : status === "awaiting_reimbursement" ? (!!e.reimbursable && !e.reimbursed_at)
          : true,
      )
      .filter((e) => cat === "all" ? true : (e.category ?? "other") === cat)
      .filter((e) => q ? e.name.toLowerCase().includes(q.toLowerCase()) : true)
      .filter((e) => inRange(e.due_date, range.resolved));
    const minN = Number(min); const maxN = Number(max);
    if (Number.isFinite(minN) && min !== "") arr = arr.filter((e) => Number(e.amount) >= minN);
    if (Number.isFinite(maxN) && max !== "") arr = arr.filter((e) => Number(e.amount) <= maxN);
    if (sort === "amount") arr = [...arr].sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sort === "name") arr = [...arr].sort((a, b) => a.name.localeCompare(b.name));
    else arr = [...arr].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    return arr;
  }, [items, status, cat, q, min, max, sort, range.resolved]);

  const total = filtered.reduce((s, e) => s + Number(e.amount), 0);
  const unpaid = filtered.filter((e) => !e.paid).reduce((s, e) => s + Number(e.amount), 0);
  const owedBack = filtered
    .filter((e) => e.reimbursable && !e.reimbursed_at)
    .reduce((s, e) => s + Number(e.amount), 0);

  const toggleSelect = useCallback((id: string, v: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (v) next.add(id); else next.delete(id);
      if (next.size === 0) setSelectMode(false);
      return next;
    });
  }, []);

  async function deleteOne(e: any) {
    const ok = await confirm({
      title: `Delete "${e.name}"?`,
      description: "This expense will be permanently removed.",
      confirmLabel: "Delete", destructive: true,
    });
    if (ok) remove.mutate(e.id);
  }

  return (
    <PageShell
      title="Expenses"
      subtitle="What goes out, every month."
      action={
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} size="icon" className="h-10 w-10 md:hidden" aria-label="New expense">
          <Plus className="h-4 w-4" />
        </Button>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Stat label="Total shown" value={fmt(total)} />
        <Stat label="Still due" value={fmt(unpaid)} accent />
      </div>
      {owedBack > 0 && (
        <div className="mb-4">
          <Stat label="Awaiting reimbursement" value={fmt(owedBack)} />
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <ReimbursementReportMenu />
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="hidden h-10 gap-2 md:inline-flex">
          <Plus className="h-4 w-4" />New
        </Button>
      </div>

      <RangeFilterBar value={range.value} onChange={range.setValue} count={filtered.length} />

      <div className="mb-2 mt-2 flex items-center justify-end gap-2 text-xs text-muted-foreground">
        <Switch
          id="show-archived"
          checked={showArchived}
          onCheckedChange={setShowArchived}
          aria-label="Show archived expenses"
        />
        <Label htmlFor="show-archived" className="cursor-pointer select-none">
          Show archived
        </Label>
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
        statusOptions={[
          { value: "all", label: "All" },
          { value: "unpaid", label: "Unpaid" },
          { value: "paid", label: "Paid" },
          { value: "reimbursable", label: "Reimbursable" },
          { value: "awaiting_reimbursement", label: "Awaiting reimbursement" },
        ]}
        extras={
          <>
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger className="h-10 w-[140px] bg-card"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              value={min} onChange={(e) => setMin(e.target.value)}
              placeholder="min $" inputMode="decimal"
              className="h-10 w-24 bg-card"
            />
            <Input
              value={max} onChange={(e) => setMax(e.target.value)}
              placeholder="max $" inputMode="decimal"
              className="h-10 w-24 bg-card"
            />
          </>
        }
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
          icon={<Receipt className="h-5 w-5" />}
          title="No matches"
          description="Adjust your filters or add a new expense."
          action={
            <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="gap-2">
              <Plus className="h-4 w-4" />New expense
            </Button>
          }
        />
      ) : (
        <VirtualList
          items={filtered}
          ariaLabel="Expenses"
          estimateSize={68}
          className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70 paper"
          renderItem={(e) => {
            const leading = e.paid
              ? <Check className="h-5 w-5 text-primary" />
              : <Circle className="h-5 w-5 text-muted-foreground/50" />;
            const meta = (
              <>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wider">
                  {e.category ?? "other"}
                </span>
                {e.due_date && (
                  <span className="font-medium text-foreground/80">
                    {format(parseISO(e.due_date), "MMM d, yyyy")}
                  </span>
                )}
                <DueBadge date={e.due_date} />
                {e.recurrence && e.recurrence !== "none" && (
                  <span className="uppercase tracking-wider">{e.recurrence}</span>
                )}
                {(e.payment_account_name || e.payment_account_last4) && (
                  <span className="rounded-full border border-border/60 px-2 py-0.5 text-[10px] text-foreground/70">
                    {e.payment_account_name ?? "Card"}{e.payment_account_last4 ? ` ••${e.payment_account_last4}` : ""}
                  </span>
                )}
                {e.archived_at && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                    archived
                  </span>
                )}
                {reimburseStage(e) && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider ${
                      reimburseStage(e) === "reimbursed"
                        ? "bg-primary/10 text-primary"
                        : "border border-primary/40 text-primary"
                    }`}
                  >
                    {reimburseStage(e) === "reimbursed"
                      ? "reimbursed"
                      : reimburseStage(e) === "submitted"
                        ? "submitted"
                        : "reimbursable"}
                    {e.reimburse_from ? ` · ${e.reimburse_from}` : ""}
                  </span>
                )}
              </>
            );
            return (
              <ListItem
                id={e.id}
                leading={leading}
                title={e.name}
                meta={meta}
                done={e.paid}
                selectMode={selectMode}
                selected={selected.has(e.id)}
                onSelectChange={(v) => toggleSelect(e.id, v)}
                onActivate={() => flip.mutate({ id: e.id, paid: !e.paid })}
                onLongPress={() => { setSelectMode(true); toggleSelect(e.id, true); }}
                trailing={
                  <span className={`font-serif text-base sm:text-lg ${e.paid ? "text-muted-foreground line-through" : ""}`}>
                    {fmt(Number(e.amount))}
                  </span>
                }
                menu={
                  <>
                    <DropdownMenuItem onSelect={() => setEditing({
                      id: e.id, name: e.name, amount: String(e.amount),
                      category: e.category ?? "other", due_date: e.due_date ?? "",
                      recurrence: (e.recurrence as Recurrence) ?? "monthly", paid: e.paid,
                      is_private: !!e.is_private,
                      payment_account_name: e.payment_account_name ?? "",
                      payment_account_last4: e.payment_account_last4 ?? "",
                      reimbursable: !!e.reimbursable,
                      reimburse_from: e.reimburse_from ?? "",
                    })}>
                      <Pencil className="h-4 w-4 mr-2" />Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Reimbursement
                    </DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={reimburseStage(e) ?? "none"}
                      onValueChange={(v) => setStage.mutate({ id: e.id, stage: v as "pending" | "submitted" | "reimbursed" })}
                    >
                      <DropdownMenuRadioItem value="pending">Needs reimbursement</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="submitted">Submitted</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="reimbursed">Reimbursed</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Category
                    </DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={e.category ?? "other"}
                      onValueChange={(v) => quickCat.mutate({ id: e.id, row: e, category: v })}
                    >
                      {CATEGORIES.map((c) => (
                        <DropdownMenuRadioItem key={c} value={c}>{c}</DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => deleteOne(e)} className="text-destructive focus:text-destructive">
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
            title: `Delete ${selected.size} expense${selected.size === 1 ? "" : "s"}?`,
            confirmLabel: "Delete", destructive: true,
          });
          if (ok) removeMany.mutate([...selected]);
        }}
      />

      <Button
        onClick={() => setEditing(emptyDraft(defaultPrivate))}
        className="fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full shadow-lg md:hidden"
        size="icon"
        aria-label="New expense"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Plus className="h-5 w-5" />
      </Button>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit expense" : "New expense"}</DialogTitle></DialogHeader>
          {editing && <ExpenseForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function ExpenseForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const canSave = d.name.trim().length > 0 && Number.isFinite(Number(d.amount));
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSave) onSave({ ...d, name: d.name.trim() }); }}
      className="space-y-3"
    >
      <div>
        <Label htmlFor="exp-name">Name</Label>
        <Input id="exp-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className="h-11" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="exp-amt">Amount</Label>
          <Input id="exp-amt" inputMode="decimal" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} className="h-11" />
        </div>
        <div>
          <Label htmlFor="exp-due">Due date</Label>
          <Input id="exp-due" type="date" value={d.due_date} onChange={(e) => setD({ ...d, due_date: e.target.value })} className="h-11" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label>Category</Label>
          <Select value={d.category} onValueChange={(v) => setD({ ...d, category: v })}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
        <div>
          <Label htmlFor="exp-pay-name">Payment account</Label>
          <Input
            id="exp-pay-name"
            placeholder="e.g. Chase Sapphire"
            value={d.payment_account_name}
            maxLength={80}
            onChange={(e) => setD({ ...d, payment_account_name: e.target.value })}
            className="h-11"
          />
        </div>
        <div>
          <Label htmlFor="exp-pay-last4">Last 4</Label>
          <Input
            id="exp-pay-last4"
            placeholder="1234"
            inputMode="numeric"
            maxLength={4}
            value={d.payment_account_last4}
            onChange={(e) => setD({ ...d, payment_account_last4: e.target.value.replace(/\D/g, "").slice(0, 4) })}
            className="h-11"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={d.paid} onCheckedChange={(v) => setD({ ...d, paid: Boolean(v) })} /> Marked paid
      </label>
      <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={d.reimbursable}
            onCheckedChange={(v) => setD({ ...d, reimbursable: Boolean(v) })}
          />
          <HandCoins className="h-4 w-4 text-primary" />
          Needs reimbursement
        </label>
        {d.reimbursable && (
          <div className="mt-3">
            <Label htmlFor="exp-reimburse-from">Reimburse from</Label>
            <Input
              id="exp-reimburse-from"
              placeholder="e.g. Woody Ford"
              maxLength={80}
              value={d.reimburse_from}
              onChange={(e) => setD({ ...d, reimburse_from: e.target.value })}
              className="h-11"
            />
          </div>
        )}
      </div>
      <VaultToggle
        idSuffix="expense"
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

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 paper sm:p-4 ${accent ? "border-primary/30 bg-primary/5" : "border-border/60 bg-card/70"}`}>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground sm:text-xs">{label}</div>
      <div className={`mt-1 font-serif text-xl sm:text-3xl ${accent ? "text-primary" : ""}`}>{value}</div>
    </div>
  );
}