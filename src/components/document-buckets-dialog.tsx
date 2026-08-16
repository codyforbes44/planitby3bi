import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listDocumentBuckets, createDocumentBucket, updateDocumentBucket, deleteDocumentBucket,
} from "@/lib/documents.functions";
import { listAreas } from "@/lib/data.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useConfirm } from "@/components/confirm-dialog";
import { toast } from "sonner";
import { FolderPlus, Pencil, Trash2, Check, X } from "lucide-react";

export type DocumentBucket = {
  id: string;
  name: string;
  description: string | null;
  area_slug: string | null;
  position: number;
};

const NO_AREA = "__none__";

/**
 * Add / rename / delete document buckets and tie each one to an app category.
 * Deleting a bucket keeps its files — they just become "Unfiled".
 */
export function DocumentBucketsDialog() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const listB = useServerFn(listDocumentBuckets);
  const listA = useServerFn(listAreas);
  const create = useServerFn(createDocumentBucket);
  const update = useServerFn(updateDocumentBucket);
  const remove = useServerFn(deleteDocumentBucket);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState<string>(NO_AREA);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editArea, setEditArea] = useState<string>(NO_AREA);

  const buckets = useQuery({ queryKey: ["document-buckets"], queryFn: () => listB({}) });
  const areas = useQuery({ queryKey: ["areas"], queryFn: () => listA({}) });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["document-buckets"] });
    qc.invalidateQueries({ queryKey: ["documents"] });
  };

  const createM = useMutation({
    mutationFn: () =>
      create({ data: { name: name.trim(), area_slug: area === NO_AREA ? null : area } }),
    onSuccess: () => { setName(""); setArea(NO_AREA); refresh(); toast.success("Bucket created"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateM = useMutation({
    mutationFn: (v: { id: string; name: string; area_slug: string | null }) => update({ data: v }),
    onSuccess: () => { setEditing(null); refresh(); toast.success("Bucket updated"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeM = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => { refresh(); toast.success("Bucket deleted — its files are now unfiled"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const areaName = (slug: string | null) =>
    (areas.data ?? []).find((a) => a.slug === slug)?.name ?? null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full justify-start gap-2 sm:w-auto">
          <FolderPlus className="h-4 w-4" /> Manage buckets
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Document buckets</DialogTitle>
        </DialogHeader>

        <form
          className="space-y-3 rounded-lg border border-border/60 p-3"
          onSubmit={(e) => { e.preventDefault(); if (name.trim()) createM.mutate(); }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="bucket-name">New bucket</Label>
            <Input
              id="bucket-name" value={name} onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Utilities" className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={area} onValueChange={setArea}>
              <SelectTrigger className="h-11"><SelectValue placeholder="No category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_AREA}>No category</SelectItem>
                {(areas.data ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.slug}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={!name.trim() || createM.isPending} className="h-11 w-full">
            Add bucket
          </Button>
        </form>

        <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60">
          {(buckets.data ?? []).length === 0 && (
            <li className="p-3 text-sm italic text-muted-foreground">No buckets yet.</li>
          )}
          {(buckets.data ?? []).map((b) => (
            <li key={b.id} className="p-3">
              {editing === b.id ? (
                <div className="space-y-2">
                  <Input
                    value={editName} onChange={(e) => setEditName(e.target.value)}
                    aria-label="Bucket name" className="h-11"
                  />
                  <Select value={editArea} onValueChange={setEditArea}>
                    <SelectTrigger className="h-11"><SelectValue placeholder="No category" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_AREA}>No category</SelectItem>
                      {(areas.data ?? []).map((a) => (
                        <SelectItem key={a.id} value={a.slug}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm" variant="ghost" className="h-10 w-10 p-0" aria-label="Cancel"
                      onClick={() => setEditing(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm" className="h-10 w-10 p-0" aria-label="Save bucket"
                      disabled={!editName.trim()}
                      onClick={() => updateM.mutate({
                        id: b.id,
                        name: editName.trim(),
                        area_slug: editArea === NO_AREA ? null : editArea,
                      })}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{b.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {areaName(b.area_slug) ? `Category: ${areaName(b.area_slug)}` : "No category"}
                    </div>
                  </div>
                  <Button
                    size="sm" variant="ghost" className="h-10 w-10 p-0" aria-label={`Edit ${b.name}`}
                    onClick={() => {
                      setEditing(b.id);
                      setEditName(b.name);
                      setEditArea(b.area_slug ?? NO_AREA);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm" variant="ghost" aria-label={`Delete ${b.name}`}
                    className="h-10 w-10 p-0 text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      const ok = await confirm({
                        title: `Delete "${b.name}"?`,
                        description: "Files stay in your library and become unfiled.",
                        confirmLabel: "Delete", destructive: true,
                      });
                      if (ok) removeM.mutate(b.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
