import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listVaultNotes, upsertVaultNote, deleteVaultNote, listVaultItems,
  setItemPrivate, getVaultLock, setVaultPin, verifyVaultPin,
} from "@/lib/vault.functions";
import { useVault } from "@/stores/vault";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Lock, LockOpen, Plus, Trash2, EyeOff, Shield } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/vault")({
  head: () => ({
    meta: [
      { title: "Vault \u2014 plan.It" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: VaultPage,
});

function VaultPage() {
  const { unlocked, unlock, lock } = useVault();
  const lockState = useServerFn(getVaultLock);
  const { data: lockInfo } = useQuery({ queryKey: ["vault-lock"], queryFn: () => lockState({}) });

  useEffect(() => () => lock(), [lock]);

  if (!lockInfo) return <div className="p-10 text-sm text-muted-foreground">Loading\u2026</div>;
  if (!unlocked) return <UnlockGate hasPin={lockInfo.hasPin} onUnlock={unlock} />;
  return <VaultContents />;
}

function UnlockGate({ hasPin, onUnlock }: { hasPin: boolean; onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [setting, setSetting] = useState(false);
  const verify = useServerFn(verifyVaultPin);
  const setp = useServerFn(setVaultPin);
  const qc = useQueryClient();

  const submit = async () => {
    if (hasPin) {
      const r = await verify({ data: { pin } });
      if (!r.ok) return toast.error("Incorrect PIN");
      onUnlock();
    } else if (setting) {
      if (pin.length < 4) return toast.error("PIN must be at least 4 characters");
      await setp({ data: { pin } });
      qc.invalidateQueries({ queryKey: ["vault-lock"] });
      onUnlock();
    } else {
      onUnlock();
    }
  };

  return (
    <div className="mx-auto flex min-h-[60dvh] w-full max-w-sm flex-col items-center justify-center px-6 py-16 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-full border border-primary/30 bg-primary/5 text-primary">
        <Shield className="h-6 w-6" />
      </div>
      <h1 className="mt-4 font-serif text-2xl">Vault</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Private notes and items. Nothing in the Vault appears in totals, Today, the calendar, or exports while it is closed.
      </p>

      {hasPin ? (
        <>
          <Input
            type="password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)}
            placeholder="Enter PIN" className="mt-6"
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
          <Button className="mt-3 w-full" onClick={submit}><LockOpen className="mr-2 h-4 w-4" /> Unlock</Button>
        </>
      ) : setting ? (
        <>
          <Input
            type="password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)}
            placeholder="Choose a PIN (min 4 chars)" className="mt-6"
          />
          <Button className="mt-3 w-full" onClick={submit}>Set PIN & open</Button>
          <button onClick={() => setSetting(false)} className="mt-2 text-xs text-muted-foreground underline">cancel</button>
        </>
      ) : (
        <div className="mt-6 flex w-full flex-col gap-2">
          <Button onClick={onUnlock}><LockOpen className="mr-2 h-4 w-4" /> Open Vault</Button>
          <Button variant="outline" onClick={() => setSetting(true)}>
            <Lock className="mr-2 h-4 w-4" /> Set a PIN
          </Button>
        </div>
      )}
    </div>
  );
}

function VaultContents() {
  const qc = useQueryClient();
  const listNotes = useServerFn(listVaultNotes);
  const listItems = useServerFn(listVaultItems);
  const upsert = useServerFn(upsertVaultNote);
  const del = useServerFn(deleteVaultNote);
  const togglePrivate = useServerFn(setItemPrivate);

  const notesQ = useQuery({ queryKey: ["vault-notes"], queryFn: () => listNotes({}) });
  const itemsQ = useQuery({ queryKey: ["vault-items"], queryFn: () => listItems({}) });

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const add = useMutation({
    mutationFn: () => upsert({ data: { title: title.trim(), body: body.trim() } }),
    onSuccess: () => {
      setTitle(""); setBody("");
      qc.invalidateQueries({ queryKey: ["vault-notes"] });
    },
  });

  const removeNote = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vault-notes"] }),
  });

  const unprivate = useMutation({
    mutationFn: (v: { kind: any; id: string }) => togglePrivate({ data: { ...v, is_private: false } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vault-items"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const totals = useMemo(() => {
    const it = itemsQ.data;
    if (!it) return { expenses: 0, pawn: 0 };
    return {
      expenses: it.expenses.reduce((s, e: any) => s + Number(e.amount || 0), 0),
      pawn: it.pawn.reduce((s, p: any) => s + Number(p.amount || 0), 0),
    };
  }, [itemsQ.data]);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-5 sm:px-6 sm:pt-8 md:pb-10">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.25em] text-primary">
            <Shield className="h-3.5 w-3.5" /> Private
          </div>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Vault</h1>
          <p className="mt-1 text-sm text-muted-foreground">Visible here only. Closes when you navigate away.</p>
        </div>
      </header>

      <section className="mb-8">
        <h2 className="mb-3 font-serif text-lg">New private note</h2>
        <Card className="space-y-2 p-3 paper">
          <Input placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea
            placeholder="Write something only you can see\u2026" value={body}
            onChange={(e) => setBody(e.target.value)} rows={4}
          />
          <div className="flex justify-end">
            <Button onClick={() => add.mutate()} disabled={!body.trim() && !title.trim()}>
              <Plus className="mr-2 h-4 w-4" /> Save note
            </Button>
          </div>
        </Card>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-serif text-lg">Notes</h2>
        {!notesQ.data || notesQ.data.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">No private notes yet.</p>
        ) : (
          <ul className="space-y-2">
            {notesQ.data.map((n) => (
              <li key={n.id}>
                <Card className="flex items-start justify-between gap-3 p-4 paper">
                  <div className="min-w-0 flex-1">
                    {n.title && <div className="font-serif text-base">{n.title}</div>}
                    <div className="whitespace-pre-wrap text-sm text-muted-foreground">{n.body}</div>
                  </div>
                  <button
                    onClick={() => removeNote.mutate(n.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Delete note"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-serif text-lg">Private items</h2>
          <div className="text-xs text-muted-foreground">
            ${totals.expenses.toFixed(0)} expenses \u00b7 ${totals.pawn.toFixed(0)} one off's
          </div>
        </div>

        {itemsQ.data && (
          <div className="grid gap-3 sm:grid-cols-2">
            <ItemGroup label="Priorities" items={itemsQ.data.priorities} onUnprivate={(id) => unprivate.mutate({ kind: "priorities", id })} render={(p: any) => p.title} />
            <ItemGroup label="Tasks"      items={itemsQ.data.tasks}      onUnprivate={(id) => unprivate.mutate({ kind: "tasks",      id })} render={(t: any) => `${t.title} \u00b7 ${t.area}`} />
            <ItemGroup label="Expenses"   items={itemsQ.data.expenses}   onUnprivate={(id) => unprivate.mutate({ kind: "expenses",   id })} render={(e: any) => `${e.name} \u00b7 $${Number(e.amount).toFixed(0)}`} />
            <ItemGroup label="One Off's"  items={itemsQ.data.pawn}       onUnprivate={(id) => unprivate.mutate({ kind: "pawn_items", id })} render={(p: any) => `${p.item} \u00b7 $${Number(p.amount).toFixed(0)}`} />
            <ItemGroup label="Grocery"    items={itemsQ.data.grocery}    onUnprivate={(id) => unprivate.mutate({ kind: "grocery_items", id })} render={(g: any) => g.name} />
          </div>
        )}
      </section>
    </div>
  );
}

function ItemGroup({ label, items, render, onUnprivate }: {
  label: string; items: any[] | undefined; render: (it: any) => string; onUnprivate: (id: string) => void;
}) {
  return (
    <Card className="p-4 paper">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{items?.length ?? 0}</span>
      </div>
      {!items || items.length === 0 ? (
        <p className="text-xs italic text-muted-foreground">None.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2">
              <span className="truncate">{render(it)}</span>
              <button
                onClick={() => onUnprivate(it.id)}
                className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
                title="Move out of Vault"
              >
                <EyeOff className="inline h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}