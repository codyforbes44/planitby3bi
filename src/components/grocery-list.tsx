import { memo, useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listGrocery, addGroceryItem, updateGroceryItem, deleteGroceryItem,
  clearCheckedGrocery, recentGroceryNames,
} from "@/lib/data.functions";
import {
  GROCERY_CATEGORIES, STORE_ORDER, guessCategory, parseQuickAdd,
  type GroceryCategory,
} from "@/lib/grocery";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Tabs, TabsList, TabsTrigger, TabsContent,
} from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/empty-state";
import { ListSkeleton } from "@/components/list-skeleton";
import { useConfirm } from "@/components/confirm-dialog";
import { toast } from "sonner";
import {
  ShoppingBasket, Plus, Trash2, Pencil, Eraser, ChevronDown, ChevronRight, Check,
} from "lucide-react";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";

type Row = {
  id: string; name: string; qty: number; unit: string | null;
  category: string; note: string | null; aisle: string | null;
  est_price: number | null; checked: boolean; position: number; is_private?: boolean;
};

export function GroceryList() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listGrocery);
  const add = useServerFn(addGroceryItem);
  const update = useServerFn(updateGroceryItem);
  const del = useServerFn(deleteGroceryItem);
  const clear = useServerFn(clearCheckedGrocery);
  const recent = useServerFn(recentGroceryNames);
  const key = ["grocery", scope] as const;

  const { data: rawItems = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { private: isVault } }),
  });
  const items = rawItems as unknown as Row[];
  const { data: recents = [] } = useQuery({
    queryKey: ["grocery", "recent"],
    queryFn: () => recent({}),
    staleTime: 60_000,
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: key });

  const addMut = useMutation({
    mutationFn: (v: {
      name: string; qty: number; unit: string | null; category: GroceryCategory; is_private: boolean;
    }) => add({ data: v }),
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["grocery"] });
      qc.invalidateQueries({ queryKey: ["vault-items"] });
      qc.invalidateQueries({ queryKey: ["grocery", "recent"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggleMut = useMutation({
    mutationFn: (v: { id: string; checked: boolean }) => update({ data: v }),
    onMutate: async (v) => {
      qc.setQueryData<Row[]>(key as unknown as readonly unknown[], (prev = []) =>
        prev.map((r) => (r.id === v.id ? { ...r, checked: v.checked } : r)),
      );
    },
    onSuccess: invalidate,
  });
  const editMut = useMutation({
    mutationFn: (v: Partial<Row> & { id: string }) =>
      update({ data: v as any }),
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["grocery"] });
      qc.invalidateQueries({ queryKey: ["vault-items"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: invalidate,
  });
  const clearMut = useMutation({
    mutationFn: () => clear({}),
    onSuccess: (r) => { invalidate(); toast.success(`Cleared ${r?.count ?? 0} item${r?.count === 1 ? "" : "s"}`); },
  });

  const [quick, setQuick] = useState("");
  const [overrideCat, setOverrideCat] = useState<GroceryCategory | "">("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [tab, setTab] = useState<"shop" | "edit">("shop");

  function submitQuick() {
    const parsed = parseQuickAdd(quick);
    if (!parsed.name) return;
    const cat = (overrideCat || guessCategory(parsed.name)) as GroceryCategory;
    addMut.mutate({
      name: parsed.name,
      qty: parsed.qty,
      unit: parsed.unit,
      category: cat,
      is_private: defaultPrivate,
    });
    setQuick("");
    setOverrideCat("");
  }

  const unchecked = items.filter((r) => !r.checked);
  const checked = items.filter((r) => r.checked);
  const grouped = useMemo(() => {
    const map: Record<string, Row[]> = {};
    for (const r of unchecked) (map[r.category] ||= []).push(r);
    return STORE_ORDER
      .filter((c) => map[c]?.length)
      .map((c) => ({ category: c, rows: map[c]! }));
  }, [unchecked]);

  const total = unchecked.reduce((s, r) => s + (r.est_price ?? 0) * (r.qty || 1), 0);

  return (
    <div className="space-y-3">
      <div className="sticky top-14 z-10 -mx-4 bg-background/95 px-4 pb-2 pt-1 backdrop-blur sm:-mx-6 sm:px-6">
        <form
          onSubmit={(e) => { e.preventDefault(); submitQuick(); }}
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative flex-1 min-w-[200px]">
            <Input
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
              placeholder='Add item — try "2 lb chicken"'
              className="h-11 pr-10"
              aria-label="Add item"
              list="grocery-recents"
              autoComplete="off"
            />
            <datalist id="grocery-recents">
              {recents.map((r) => <option key={r.name} value={r.name} />)}
            </datalist>
          </div>
          <Select
            value={overrideCat || "auto"}
            onValueChange={(v) => setOverrideCat(v === "auto" ? "" : (v as GroceryCategory))}
          >
            <SelectTrigger className="h-11 w-[130px]" aria-label="Category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto category</SelectItem>
              {GROCERY_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="submit" className="h-11 gap-1" disabled={!quick.trim()}>
            <Plus className="h-4 w-4" />Add
          </Button>
        </form>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className="flex items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="shop">Shopping</TabsTrigger>
            <TabsTrigger value="edit">Edit</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{unchecked.length} to get</span>
            {total > 0 && <span>· ~${total.toFixed(2)}</span>}
          </div>
        </div>

        <TabsContent value="shop" className="mt-3 space-y-4">
          {isLoading ? (
            <ListSkeleton />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<ShoppingBasket className="h-5 w-5" />}
              title="Your list is empty"
              description='Add an item above. Tip: type "2 lb chicken" to set qty + unit in one go.'
            />
          ) : (
            <>
              {grouped.map(({ category, rows }) => (
                <CategorySection
                  key={category}
                  title={category}
                  rows={rows}
                  onToggle={(id, v) => toggleMut.mutate({ id, checked: v })}
                  onEdit={setEditing}
                  onDelete={(r) => delMut.mutate(r.id)}
                />
              ))}
              {checked.length > 0 && (
                <CheckedGroup
                  rows={checked}
                  onToggle={(id, v) => toggleMut.mutate({ id, checked: v })}
                  onClear={async () => {
                    const ok = await confirm({
                      title: `Clear ${checked.length} checked item${checked.length === 1 ? "" : "s"}?`,
                      confirmLabel: "Clear", destructive: true,
                    });
                    if (ok) clearMut.mutate();
                  }}
                />
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="edit" className="mt-3">
          {items.length === 0 ? (
            <EmptyState
              icon={<ShoppingBasket className="h-5 w-5" />}
              title="Nothing to edit yet"
              description="Add an item above to start your list."
            />
          ) : (
            <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70 paper">
              {items.map((r) => (
                <EditRow
                  key={r.id}
                  row={r}
                  onEdit={() => setEditing(r)}
                  onDelete={() => delMut.mutate(r.id)}
                />
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit item</DialogTitle></DialogHeader>
          {editing && (
            <EditForm
              initial={editing}
              onSave={(v) => editMut.mutate({ id: editing.id, ...v })}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const CategorySection = memo(function CategorySection({
  title, rows, onToggle, onEdit, onDelete,
}: {
  title: string;
  rows: Row[];
  onToggle: (id: string, v: boolean) => void;
  onEdit: (r: Row) => void;
  onDelete: (r: Row) => void;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-border/60 bg-card/70 paper">
      <header className="flex items-center justify-between border-b border-border/40 px-3 py-2 text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>{title}</span>
        <span className="tabular-nums">{rows.length}</span>
      </header>
      <ul className="divide-y divide-border/60">
        {rows.map((r) => (
          <ShopRow key={r.id} row={r} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </ul>
    </section>
  );
});

const ShopRow = memo(function ShopRow({
  row, onToggle, onEdit, onDelete,
}: {
  row: Row;
  onToggle: (id: string, v: boolean) => void;
  onEdit: (r: Row) => void;
  onDelete: (r: Row) => void;
}) {
  const toggle = useCallback(() => onToggle(row.id, !row.checked), [row, onToggle]);
  const qtyLabel = row.qty && row.qty !== 1 ? `${row.qty}${row.unit ? ` ${row.unit}` : ""}` : row.unit ?? "";
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        className="flex flex-1 items-center gap-3 px-3 py-3 text-left min-h-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-pressed={row.checked}
      >
        <span
          aria-hidden
          className={`grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border ${
            row.checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background"
          }`}
        >
          {row.checked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
        </span>
        <span className="flex-1 min-w-0">
          <span className={`block text-sm sm:text-base ${row.checked ? "line-through text-muted-foreground" : ""}`}>
            {row.name}
          </span>
          {(qtyLabel || row.note || row.aisle) && (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {qtyLabel && <span>{qtyLabel}</span>}
              {row.aisle && <span>· aisle {row.aisle}</span>}
              {row.note && <span>· {row.note}</span>}
            </span>
          )}
        </span>
        {row.est_price ? (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            ${(row.est_price * (row.qty || 1)).toFixed(2)}
          </span>
        ) : null}
      </button>
      <Button variant="ghost" size="icon" aria-label="Edit" className="h-10 w-10"
        onClick={() => onEdit(row)}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Delete" className="h-10 w-10 text-destructive"
        onClick={() => onDelete(row)}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
});

function CheckedGroup({
  rows, onToggle, onClear,
}: {
  rows: Row[];
  onToggle: (id: string, v: boolean) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-lg border border-border/60 bg-card/40 paper">
      <header className="flex items-center justify-between px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground"
          aria-expanded={open}
        >
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          Got it ({rows.length})
        </button>
        <Button variant="ghost" size="sm" onClick={onClear} className="gap-1 text-xs">
          <Eraser className="h-3.5 w-3.5" />Clear
        </Button>
      </header>
      {open && (
        <ul className="divide-y divide-border/40">
          {rows.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onToggle(r.id, false)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-muted-foreground"
              >
                <Checkbox checked aria-label="" className="pointer-events-none" />
                <span className="flex-1 truncate line-through">{r.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EditRow({ row, onEdit, onDelete }: { row: Row; onEdit: () => void; onDelete: () => void }) {
  return (
    <li className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-3 py-2">
      <button type="button" onClick={onEdit} className="text-left min-w-0">
        <div className={`truncate text-sm ${row.checked ? "line-through text-muted-foreground" : ""}`}>
          {row.name}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {row.category} · {row.qty || 1}{row.unit ? ` ${row.unit}` : ""}
          {row.est_price ? ` · $${Number(row.est_price).toFixed(2)}` : ""}
        </div>
      </button>
      <Button variant="ghost" size="icon" aria-label="Edit" className="h-9 w-9" onClick={onEdit}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Delete" className="h-9 w-9 text-destructive" onClick={onDelete}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
}

function EditForm({
  initial, onSave, onCancel,
}: {
  initial: Row;
  onSave: (v: Partial<Row>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [qty, setQty] = useState(String(initial.qty ?? 1));
  const [unit, setUnit] = useState(initial.unit ?? "");
  const [category, setCategory] = useState<GroceryCategory>(initial.category as GroceryCategory);
  const [aisle, setAisle] = useState(initial.aisle ?? "");
  const [price, setPrice] = useState(initial.est_price != null ? String(initial.est_price) : "");
  const [note, setNote] = useState(initial.note ?? "");
  const [isPrivate, setIsPrivate] = useState(!!initial.is_private);
  const canSave = name.trim().length > 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave) return;
        const qtyNum = Number(qty);
        const priceNum = price ? Number(price) : null;
        onSave({
          name: name.trim(),
          qty: isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 1,
          unit: unit.trim() || null,
          category,
          aisle: aisle.trim() || null,
          est_price: priceNum != null && isFinite(priceNum) && priceNum >= 0 ? priceNum : null,
          note: note.trim() || null,
          is_private: isPrivate,
        });
      }}
      className="space-y-3"
    >
      <div>
        <Label htmlFor="g-name">Item</Label>
        <Input id="g-name" value={name} onChange={(e) => setName(e.target.value)} className="h-11" autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="g-qty">Qty</Label>
          <Input id="g-qty" type="number" min="0" step="any" value={qty}
            onChange={(e) => setQty(e.target.value)} className="h-11" />
        </div>
        <div>
          <Label htmlFor="g-unit">Unit</Label>
          <Input id="g-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="h-11"
            placeholder="lb, oz, pk…" />
        </div>
      </div>
      <div>
        <Label>Category</Label>
        <Select value={category} onValueChange={(v) => setCategory(v as GroceryCategory)}>
          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
          <SelectContent>
            {GROCERY_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="g-aisle">Aisle</Label>
          <Input id="g-aisle" value={aisle} onChange={(e) => setAisle(e.target.value)} className="h-11" />
        </div>
        <div>
          <Label htmlFor="g-price">Est. price ($)</Label>
          <Input id="g-price" type="number" min="0" step="0.01" value={price}
            onChange={(e) => setPrice(e.target.value)} className="h-11" />
        </div>
      </div>
      <div>
        <Label htmlFor="g-note">Note</Label>
        <Input id="g-note" value={note} onChange={(e) => setNote(e.target.value)} className="h-11"
          placeholder="optional" />
      </div>
      <VaultToggle
        idSuffix="grocery"
        value={isPrivate}
        onChange={setIsPrivate}
      />
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={!canSave}>Save</Button>
      </DialogFooter>
    </form>
  );
}