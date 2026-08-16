import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  createCustomLook,
  deleteCustomLook,
  updateCustomLook,
  LOOKS_BUCKET,
} from "@/lib/looks.functions";
import { ASSISTANT_LOOKS, type CustomLook } from "@/lib/assistant-looks";
import { AssistantAvatar } from "@/components/assistant-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCENTS = ["primary", "accent", "secondary"] as const;

export function ManageLooksDialog({
  open,
  onOpenChange,
  customLooks,
  currentLook,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customLooks: CustomLook[];
  currentLook: string;
  onSelect: (id: string) => void;
}) {
  const qc = useQueryClient();
  const create = useServerFn(createCustomLook);
  const update = useServerFn(updateCustomLook);
  const remove = useServerFn(deleteCustomLook);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [accent, setAccent] = useState<(typeof ACCENTS)[number]>("primary");
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTagline, setEditTagline] = useState("");

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["assistant-looks"] });
  };

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose an image first");
      if (!file.type.startsWith("image/")) throw new Error("That file isn’t an image");
      if (file.size > MAX_BYTES) throw new Error("Image must be under 5 MB");
      const { data: session } = await supabase.auth.getUser();
      const uid = session.user?.id;
      if (!uid) throw new Error("Please sign in again");
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${uid}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from(LOOKS_BUCKET).upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) throw new Error(error.message);
      return create({
        data: {
          name: name.trim() || "My look",
          tagline: tagline.trim() || undefined,
          accent,
          storage_path: path,
        },
      });
    },
    onSuccess: () => {
      toast.success("Look added");
      setName("");
      setTagline("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveEdit = useMutation({
    mutationFn: async (id: string) =>
      update({ data: { id, name: editName.trim(), tagline: editTagline.trim() || null } }),
    onSuccess: () => {
      setEditing(null);
      refresh();
      toast.success("Look updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("Look removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage Looks</DialogTitle>
          <DialogDescription>
            Upload your own assistant avatars, rename them, or remove ones you no longer use.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <h3 className="text-sm font-medium">Your uploads</h3>
          {customLooks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No custom looks yet.</p>
          ) : (
            <ul className="space-y-2">
              {customLooks.map((l) => (
                <li key={l.id} className="flex items-center gap-3 rounded-lg border p-2">
                  <AssistantAvatar look={l.id} state="idle" size={44} />
                  {editing === l.id ? (
                    <div className="flex-1 space-y-2">
                      <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
                      <Input
                        value={editTagline}
                        onChange={(e) => setEditTagline(e.target.value)}
                        placeholder="Tagline"
                      />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => saveEdit.mutate(l.id)}>
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{l.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{l.tagline}</p>
                      </div>
                      <Button
                        size="sm"
                        variant={currentLook === l.id ? "secondary" : "outline"}
                        onClick={() => onSelect(l.id)}
                      >
                        {currentLook === l.id ? "Active" : "Use"}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Rename ${l.name}`}
                        onClick={() => {
                          setEditing(l.id);
                          setEditName(l.name);
                          setEditTagline(l.tagline ?? "");
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${l.name}`}
                        onClick={() => del.mutate(l.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 border-t pt-4">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Plus className="h-4 w-4" /> Add a look
          </h3>
          <div className="space-y-2">
            <Label htmlFor="look-name">Name</Label>
            <Input
              id="look-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sable"
              maxLength={60}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="look-tagline">Tagline</Label>
            <Input
              id="look-tagline"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Short description"
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label>Accent</Label>
            <Select value={accent} onValueChange={(v) => setAccent(v as typeof accent)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACCENTS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="look-file">Image (square works best, max 5 MB)</Label>
            <Input
              id="look-file"
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <Button
            className="w-full"
            disabled={!file || upload.isPending}
            onClick={() => upload.mutate()}
          >
            {upload.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            Upload look
          </Button>
        </section>

        <p className="border-t pt-3 text-xs text-muted-foreground">
          Built-in looks ({ASSISTANT_LOOKS.map((l) => l.name).join(", ")}) can’t be edited or
          deleted, but you can always switch back to them.
        </p>
      </DialogContent>
    </Dialog>
  );
}
