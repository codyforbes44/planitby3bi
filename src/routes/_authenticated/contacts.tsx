import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listContacts, upsertContact, deleteContact, CONTACT_LABELS } from "@/lib/contacts.functions";
import { PageShell } from "@/components/page-shell";
import { appMeta } from "@/lib/seo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ListItem } from "@/components/list-item";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { VirtualList } from "@/components/virtual-list";
import { useConfirm } from "@/components/confirm-dialog";
import { useVaultScope, useDefaultPrivate, VaultToggle } from "@/components/vault-scope";
import { Contact as ContactIcon, Phone, Plus, Pencil, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/contacts")({
  head: () => appMeta("Contacts"),
  component: () => <ContactsView />,
});

type Draft = {
  id?: string;
  name: string;
  phone: string;
  label: string;
  notes: string;
  favorite: boolean;
  is_private: boolean;
};

function emptyDraft(isPrivate = false): Draft {
  return { name: "", phone: "", label: "mobile", notes: "", favorite: false, is_private: isPrivate };
}

export function ContactsView() {
  const scope = useVaultScope();
  const defaultPrivate = useDefaultPrivate();
  const isVault = scope === "vault";
  const key = ["contacts", scope] as const;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listContacts);
  const up = useServerFn(upsertContact);
  const del = useServerFn(deleteContact);

  const { data: items = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { private: isVault } }),
  });
  const inv = () => qc.invalidateQueries({ queryKey: ["contacts"] });

  const save = useMutation({
    mutationFn: (d: Draft) =>
      up({ data: {
        ...(d.id ? { id: d.id } : {}),
        name: d.name.trim(),
        phone: d.phone.trim(),
        label: d.label.trim() || null,
        notes: d.notes.trim() || null,
        favorite: d.favorite,
        is_private: d.is_private,
      } }),
    onSuccess: () => { inv(); setEditing(null); },
    onError: (e: any) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: inv });
  const star = useMutation({
    mutationFn: (row: any) =>
      up({ data: { id: row.id, name: row.name, phone: row.phone, label: row.label, notes: row.notes, favorite: !row.favorite } }),
    onSuccess: inv,
  });

  const [editing, setEditing] = useState<Draft | null>(null);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    if (!q) return items;
    const needle = q.toLowerCase();
    return items.filter((c) =>
      `${c.name} ${c.phone} ${c.label ?? ""} ${c.notes ?? ""}`.toLowerCase().includes(needle),
    );
  }, [items, q]);

  return (
    <PageShell
      title="Contacts"
      subtitle="Saved, labelled numbers. Say “call <name>” and the voice agent uses these."
      action={
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} size="icon" className="h-10 w-10 md:hidden" aria-label="New contact">
          <Plus className="h-4 w-4" />
        </Button>
      }
    >
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search contacts"
          className="h-11 sm:max-w-xs"
          aria-label="Search contacts"
        />
        <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="hidden h-10 gap-2 sm:ml-auto md:inline-flex">
          <Plus className="h-4 w-4" />New
        </Button>
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ContactIcon className="h-5 w-5" />}
          title="No contacts yet"
          description="Save the numbers you call often so you can just say “call Ally Auto”."
          action={
            <Button onClick={() => setEditing(emptyDraft(defaultPrivate))} className="gap-2">
              <Plus className="h-4 w-4" />New contact
            </Button>
          }
        />
      ) : (
        <VirtualList
          items={filtered}
          ariaLabel="Contacts"
          estimateSize={76}
          className="space-y-2"
          renderItem={(c) => (
            <div className="pb-2">
              <ListItem
                id={c.id}
                title={c.name}
                leading={
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Phone className="h-3.5 w-3.5" />
                  </span>
                }
                meta={
                  <>
                    <span>{c.phone}</span>
                    {c.label && <span>{c.label}</span>}
                    {c.notes && <span className="truncate">{c.notes}</span>}
                  </>
                }
                trailing={c.favorite ? <Badge variant="secondary" className="gap-1"><Star className="h-3 w-3" />Favorite</Badge> : null}
                menu={
                  <>
                    <DropdownMenuItem onSelect={() => setEditing({
                      id: c.id,
                      name: c.name,
                      phone: c.phone,
                      label: c.label ?? "",
                      notes: c.notes ?? "",
                      favorite: !!c.favorite,
                      is_private: !!c.is_private,
                    })}>
                      <Pencil className="mr-2 h-4 w-4" />Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href={`tel:${c.phone}`}><Phone className="mr-2 h-4 w-4" />Call {c.phone}</a>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => star.mutate(c)}>
                      <Star className="mr-2 h-4 w-4" />{c.favorite ? "Remove favorite" : "Mark favorite"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={async () => {
                        const ok = await confirm({ title: `Delete ${c.name}?`, confirmLabel: "Delete", destructive: true });
                        if (ok) remove.mutate(c.id);
                      }}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />Delete
                    </DropdownMenuItem>
                  </>
                }
              />
            </div>
          )}
        />
      )}

      <Button
        onClick={() => setEditing(emptyDraft(defaultPrivate))}
        className="fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full shadow-lg md:hidden"
        size="icon"
        aria-label="New contact"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Plus className="h-5 w-5" />
      </Button>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit contact" : "New contact"}</DialogTitle></DialogHeader>
          {editing && <ContactForm initial={editing} onSave={(d) => save.mutate(d)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

function ContactForm({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const canSave = d.name.trim().length > 0 && d.phone.trim().length >= 3;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (canSave) onSave(d); }} className="space-y-3">
      <div>
        <Label htmlFor="contact-name">Name</Label>
        <Input id="contact-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className="h-11" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="contact-phone">Phone</Label>
          <Input id="contact-phone" inputMode="tel" placeholder="(817) 555-0100" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} className="h-11" />
        </div>
        <div>
          <Label>Label</Label>
          <Select value={d.label || "other"} onValueChange={(v) => setD({ ...d, label: v })}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CONTACT_LABELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="contact-notes">Notes</Label>
        <Textarea id="contact-notes" rows={3} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} placeholder="Account number, best time to call…" />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={d.favorite} onChange={(e) => setD({ ...d, favorite: e.target.checked })} className="h-4 w-4" />
        Favorite
      </label>
      <VaultToggle idSuffix="contact" value={d.is_private} onChange={(v) => setD({ ...d, is_private: v })} />
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={!canSave}>Save</Button>
      </DialogFooter>
    </form>
  );
}
