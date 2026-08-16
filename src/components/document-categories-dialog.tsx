import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderCog, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  listDocumentBuckets, upsertDocumentBucket, deleteDocumentBucket,
} from "@/lib/documents.functions";
import { listAreas } from "@/lib/data.functions";
import { appCategoryOptions } from "@/lib/app-categories";

const NONE = "__none__";

/** Add, rename, re-map, and remove the user's document categories. */
export function DocumentCategoriesDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const listBuckets = useServerFn(listDocumentBuckets);
  const listAreasFn = useServerFn(listAreas);
  const save = useServerFn(upsertDocumentBucket);
  const remove = useServerFn(deleteDocumentBucket);

  const bucketsQ = useQuery({
    queryKey: ["document-buckets"],
    queryFn: () => listBuckets({}),
    enabled: open,
  });
  const areasQ = useQuery({ queryKey: ["areas"], queryFn: () => listAreasFn({}) });
  const options = appCategoryOptions(areasQ.data ?? []);

  const [name, setName] = useState("");
  const [area, setArea] = useState<string>(NONE);
  const [editingId, setEditingId] = useState<string | null>(null);

  const reset = () => { setName(""); setArea(NONE); setEditingId(null); };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["document-buckets"] });
    qc.invalidateQueries({ queryKey: ["documents"] });
  };

  const saveM = useMutation({
    mutationFn: () =>
      save({
        data: {
          ...(editingId ? { id: editingId } : {}),
          name: name.trim(),
          area_slug: area === NONE ? null : area,
        },
      }),
    onSuccess: () => {
      toast.success(editingId ? "Category updated" : "Category added");
      reset();
      invalidate();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save category"),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Category removed — its documents are now unfiled");
      reset();
      invalidate();
    },
    onError: () => toast.error("Could not remove category"),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full justify-center sm:w-auto">
          <FolderCog className="mr-2 h-4 w-4" /> Manage categories
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Document categories</DialogTitle>
          <DialogDescription>
            Create your own folders and link each one to an app category so filed
            documents show up next to the work they belong to.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">{editingId ? "Rename category" : "New category"}</Label>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Utilities"
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label>App category</Label>
            <Select value={area} onValueChange={setArea}>
              <SelectTrigger className="h-11"><SelectValue placeholder="Not linked" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Not linked</SelectItem>
                {options.map((o) => (
                  <SelectItem key={o.slug} value={o.slug}>{o.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2">
            <Button
              className="h-11 flex-1"
              disabled={!name.trim() || saveM.isPending}
              onClick={() => saveM.mutate()}
            >
              {saveM.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              {editingId ? "Save changes" : "Add category"}
            </Button>
            {editingId && (
              <Button variant="ghost" className="h-11" onClick={reset} aria-label="Cancel editing">
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>

          <div className="pt-2">
            <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
              Your categories
            </div>
            {bucketsQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (bucketsQ.data ?? []).length === 0 ? (
              <p className="text-sm italic text-muted-foreground">No categories yet.</p>
            ) : (
              <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60">
                {(bucketsQ.data ?? []).map((b) => (
                  <li key={b.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{b.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {b.area_slug
                          ? options.find((o) => o.slug === b.area_slug)?.name ?? b.area_slug
                          : "Not linked"}
                      </div>
                    </div>
                    <Button
                      variant="ghost" size="sm" className="h-10 w-10 p-0"
                      aria-label={`Edit ${b.name}`}
                      onClick={() => {
                        setEditingId(b.id);
                        setName(b.name);
                        setArea(b.area_slug ?? NONE);
                      }}
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost" size="sm"
                      className="h-10 w-10 p-0 text-muted-foreground hover:text-destructive"
                      aria-label={`Delete ${b.name}`}
                      onClick={() => deleteM.mutate(b.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
