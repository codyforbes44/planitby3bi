import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  listAreas, createArea, renameArea, deleteArea, reorderAreas,
} from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useConfirm } from "@/components/confirm-dialog";
import { toast } from "sonner";
import {
  Plus, Pencil, Trash2, ArrowUp, ArrowDown,
  Hammer, Briefcase, ListChecks, Home, Star, Receipt, Coins,
  Sparkles, Settings as SettingsIcon, ShoppingBasket, Heart, BookOpen,
  Bike, Plane, Car, CalendarDays, Archive, ClipboardList, type LucideIcon,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/areas")({
  head: () => ({ meta: [{ title: "Categories — plan.It" }] }),
  errorComponent: ({ error }) => (
    <PageShell title="Categories"><p role="alert" className="text-sm text-destructive">{(error as Error).message}</p></PageShell>
  ),
  component: AreasPage,
});

const ICONS: Record<string, LucideIcon> = {
  ListChecks, Hammer, Briefcase, Home, Star, Receipt, Coins, Sparkles,
  SettingsIcon, ShoppingBasket, Heart, BookOpen, Bike, Plane, Car,
  CalendarDays, Archive, ClipboardList,
};

export function iconFor(name: string | null | undefined): LucideIcon {
  if (name && ICONS[name]) return ICONS[name]!;
  return ListChecks;
}

type AreaRow = { id: string; slug: string; name: string; icon: string; color: string | null; position: number };

function AreasPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listAreas);
  const create = useServerFn(createArea);
  const rename = useServerFn(renameArea);
  const remove = useServerFn(deleteArea);
  const reorder = useServerFn(reorderAreas);

  const { data: areas = [] } = useQuery({ queryKey: ["areas"], queryFn: () => list({}) });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["areas"] });

  const [editing, setEditing] = useState<AreaRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AreaRow | null>(null);

  const createMut = useMutation({
    mutationFn: (v: { name: string; icon: string }) => create({ data: v }),
    onSuccess: () => { invalidate(); setCreating(false); toast.success("Category added"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const renameMut = useMutation({
    mutationFn: (v: { id: string; name: string; icon: string }) => rename({ data: v }),
    onSuccess: () => { invalidate(); setEditing(null); toast.success("Saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const removeMut = useMutation({
    mutationFn: (v: { id: string; reassignToSlug: string | null }) => remove({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries(); // also refresh task lists
      setDeleteTarget(null);
      toast.success("Category deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reorderMut = useMutation({
    mutationFn: (ids: string[]) => reorder({ data: { ids } }),
    onMutate: (ids) => qc.setQueryData<AreaRow[]>(["areas"], (prev = []) => {
      const map = new Map(prev.map((a) => [a.id, a]));
      return ids.map((id, i) => ({ ...(map.get(id) as AreaRow), position: i }));
    }),
    onSuccess: invalidate,
  });

  function move(idx: number, dir: -1 | 1) {
    const next = idx + dir;
    if (next < 0 || next >= areas.length) return;
    const ids = areas.map((a) => a.id);
    [ids[idx], ids[next]] = [ids[next]!, ids[idx]!];
    reorderMut.mutate(ids);
  }

  return (
    <PageShell
      title="Categories"
      subtitle="Organize your task areas. They appear in the sidebar and as their own pages."
      action={
        <Button onClick={() => setCreating(true)} className="gap-2">
          <Plus className="h-4 w-4" />New category
        </Button>
      }
    >
      {areas.length === 0 ? (
        <p className="text-sm text-muted-foreground">No categories yet.</p>
      ) : (
        <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70 paper">
          {areas.map((a, i) => {
            const Icon = iconFor(a.icon);
            return (
              <li key={a.id} className="flex items-center gap-2 px-3 py-3">
                <Icon className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <Link
                    to="/area/$slug"
                    params={{ slug: a.slug }}
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {a.name}
                  </Link>
                  <div className="text-xs text-muted-foreground">/{a.slug}</div>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" aria-label="Move up" disabled={i === 0}
                    onClick={() => move(i, -1)} className="h-9 w-9">
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Move down" disabled={i === areas.length - 1}
                    onClick={() => move(i, 1)} className="h-9 w-9">
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Rename"
                    onClick={() => setEditing(a)} className="h-9 w-9">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Delete"
                    onClick={async () => {
                      // If it's the last one, no reassignment possible.
                      if (areas.length === 1) {
                        const ok = await confirm({
                          title: `Delete "${a.name}"?`,
                          description: "All tasks in this category will be deleted.",
                          confirmLabel: "Delete", destructive: true,
                        });
                        if (ok) removeMut.mutate({ id: a.id, reassignToSlug: null });
                      } else {
                        setDeleteTarget(a);
                      }
                    }}
                    className="h-9 w-9 text-destructive hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AreaFormDialog
        open={creating}
        title="New category"
        initial={{ name: "", icon: "ListChecks" }}
        onCancel={() => setCreating(false)}
        onSave={(v) => createMut.mutate(v)}
      />
      <AreaFormDialog
        open={!!editing}
        title="Edit category"
        initial={editing ? { name: editing.name, icon: editing.icon } : { name: "", icon: "ListChecks" }}
        onCancel={() => setEditing(null)}
        onSave={(v) => editing && renameMut.mutate({ id: editing.id, ...v })}
      />
      <DeleteAreaDialog
        target={deleteTarget}
        areas={areas}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={(reassignToSlug) =>
          deleteTarget && removeMut.mutate({ id: deleteTarget.id, reassignToSlug })
        }
      />
    </PageShell>
  );
}

function AreaFormDialog({
  open, title, initial, onSave, onCancel,
}: {
  open: boolean;
  title: string;
  initial: { name: string; icon: string };
  onSave: (v: { name: string; icon: string }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState(initial.icon);
  // Reset state whenever the dialog reopens with new initial values.
  const key = `${open}-${initial.name}-${initial.icon}`;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()} key={key}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form
          onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave({ name: name.trim(), icon }); }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="area-name">Name</Label>
            <Input id="area-name" value={name} onChange={(e) => setName(e.target.value)}
              autoFocus className="h-11" placeholder="e.g. Garden" />
          </div>
          <div>
            <Label>Icon</Label>
            <div className="mt-1 grid grid-cols-6 gap-2 sm:grid-cols-9">
              {Object.entries(ICONS).map(([name, Icon]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setIcon(name)}
                  aria-label={name}
                  aria-pressed={icon === name}
                  className={`flex h-10 w-10 items-center justify-center rounded-md border transition ${
                    icon === name
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border/60 text-muted-foreground hover:bg-muted/50"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
            <Button type="submit" disabled={!name.trim()}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteAreaDialog({
  target, areas, onCancel, onConfirm,
}: {
  target: AreaRow | null;
  areas: AreaRow[];
  onCancel: () => void;
  onConfirm: (reassignToSlug: string | null) => void;
}) {
  const others = areas.filter((a) => a.id !== target?.id);
  const [mode, setMode] = useState<"reassign" | "delete">("reassign");
  const [target2, setTarget2] = useState<string>(others[0]?.slug ?? "");
  // Reset whenever target changes
  const key = target?.id ?? "none";
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onCancel()} key={key}>
      <DialogContent>
        <DialogHeader><DialogTitle>Delete "{target?.name}"?</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">Choose what to do with tasks in this category.</p>
          <label className="flex items-start gap-2">
            <input type="radio" name="mode" checked={mode === "reassign"} onChange={() => setMode("reassign")}
              className="mt-1" />
            <span className="flex-1">
              <span className="block">Move tasks to another category</span>
              <Select value={target2} onValueChange={setTarget2} disabled={mode !== "reassign"}>
                <SelectTrigger className="mt-1 h-10"><SelectValue placeholder="Pick a category" /></SelectTrigger>
                <SelectContent>
                  {others.map((o) => <SelectItem key={o.id} value={o.slug}>{o.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="mode" checked={mode === "delete"} onChange={() => setMode("delete")}
              className="mt-1" />
            <span>Delete tasks too</span>
          </label>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            variant="destructive"
            disabled={mode === "reassign" && !target2}
            onClick={() => onConfirm(mode === "reassign" ? target2 : null)}
          >Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}