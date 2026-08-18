import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Contact, Download, Mail, Phone, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  builtinAgentContacts,
  formatPhone,
  type AgentContactRow,
} from "@/lib/agent-contacts";
import {
  listAgentContacts,
  createAgentContact,
  updateAgentContact,
  deleteAgentContact,
  getMyAgentIdentity,
  listAgentVoices,
  syncAgentProfiles,
  importProfilePrompt,
} from "@/lib/agent-contacts.functions";
import { getAgentSettings, saveAgentSettings } from "@/lib/agent-settings.functions";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/agent-profiles")({
  head: () => ({
    meta: [
      { title: "Agent contact profiles — plan.It" },
      {
        name: "description",
        content:
          "Create, edit, and remove the contact identities your plan.It voice assistant can switch between.",
      },
      { property: "og:title", content: "Agent contact profiles — plan.It" },
      {
        property: "og:description",
        content: "Manage the contact identities your voice assistant can use.",
      },
    ],
  }),
  component: AgentProfilesPage,
});

type Draft = {
  name: string;
  role: string;
  phone: string;
  email: string;
  agentId: string;
  voiceId: string;
  firstMessage: string;
  promptExtra: string;
  promptOverride: string;
};
const emptyDraft: Draft = {
  name: "",
  role: "",
  phone: "",
  email: "",
  agentId: "",
  voiceId: "",
  firstMessage: "",
  promptExtra: "",
  promptOverride: "",
};

function AgentProfilesPage() {
  const qc = useQueryClient();
  const fetchAll = useServerFn(listAgentContacts);
  const fetchIdentity = useServerFn(getMyAgentIdentity);
  const create = useServerFn(createAgentContact);
  const update = useServerFn(updateAgentContact);
  const remove = useServerFn(deleteAgentContact);
  const importPrompt = useServerFn(importProfilePrompt);

  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(emptyDraft);

  const fetchVoices = useServerFn(listAgentVoices);
  const fetchSettings = useServerFn(getAgentSettings);
  const saveSettings = useServerFn(saveAgentSettings);
  const resync = useServerFn(syncAgentProfiles);
  const [prompt, setPrompt] = useState<string | null>(null);

  const voices = useQuery({
    queryKey: ["agent-voices"],
    queryFn: () => fetchVoices({}),
    staleTime: 300_000,
  });
  const settings = useQuery({
    queryKey: ["agent-settings"],
    queryFn: () => fetchSettings({}),
    staleTime: 30_000,
  });
  const defaultPrompt =
    prompt ??
    settings.data?.settings.prompt_override ??
    settings.data?.defaultPrompt ??
    "";

  const promptMut = useMutation({
    mutationFn: async (value: string) => {
      await saveSettings({ data: { prompt_override: value } });
      return await resync({});
    },
    onSuccess: (res: any) => {
      const n = Array.isArray(res) ? res.filter((r) => r.synced).length : 0;
      toast.success("Default prompt saved", {
        description: n
          ? `Synced to ${n} profile agent${n === 1 ? "" : "s"} in ElevenLabs.`
          : "No profiles have an ElevenLabs agent id yet.",
      });
      qc.invalidateQueries({ queryKey: ["agent-settings"] });
    },
    onError: (e: any) =>
      toast.error("Couldn’t save default prompt", { description: e?.message }),
  });

  const profiles = useQuery({
    queryKey: ["agent-contacts"],
    queryFn: () => fetchAll({}),
  });
  const identityQuery = useQuery({
    queryKey: ["agent-identity"],
    queryFn: () => fetchIdentity({}),
    staleTime: 60_000,
  });
  const builtins = builtinAgentContacts(
    identityQuery.data?.identity,
    identityQuery.data?.owner,
  );

  const rows = (profiles.data as AgentContactRow[] | undefined) ?? [];
  const invalidate = () => qc.invalidateQueries({ queryKey: ["agent-contacts"] });

  const createMut = useMutation({
    mutationFn: (d: Draft) =>
      create({
        data: {
          name: d.name.trim(),
          role: d.role.trim(),
          phone: d.phone.trim(),
          email: d.email.trim(),
          agent_id: d.agentId.trim(),
          voice_id: d.voiceId.trim(),
          first_message: d.firstMessage.trim(),
          prompt_extra: d.promptExtra,
          prompt_override: d.promptOverride,
        },
      }),
    onSuccess: () => {
      toast.success("Profile added");
      setDraft(emptyDraft);
      setAdding(false);
      invalidate();
    },
    onError: (e: any) => toast.error("Couldn’t add profile", { description: e?.message }),
  });

  const updateMut = useMutation({
    mutationFn: (input: Draft & { id: string }) =>
      update({
        data: {
          id: input.id,
          name: input.name.trim(),
          role: input.role.trim(),
          phone: input.phone.trim(),
          email: input.email.trim(),
          agent_id: input.agentId.trim(),
          voice_id: input.voiceId.trim(),
          first_message: input.firstMessage.trim(),
          prompt_extra: input.promptExtra,
          prompt_override: input.promptOverride,
        },
      }),
    onSuccess: () => {
      toast.success("Profile updated");
      setEditingId(null);
      invalidate();
    },
    onError: (e: any) => toast.error("Couldn’t save profile", { description: e?.message }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Profile removed");
      invalidate();
    },
    onError: (e: any) => toast.error("Couldn’t remove profile", { description: e?.message }),
  });

  const importMut = useMutation({
    mutationFn: (id: string) => importPrompt({ data: { id } }),
    onSuccess: (res: any) => {
      setEditDraft((d) => ({ ...d, promptOverride: res.prompt }));
      toast.success("Imported live prompt from ElevenLabs", {
        description: `${res.length.toLocaleString()} characters — review, then Save to make it this profile's default.`,
      });
    },
    onError: (e: any) =>
      toast.error("Couldn’t import prompt", { description: e?.message }),
  });

  return (
    <PageShell
      title="Agent profiles"
      subtitle="Contact identities your voice assistant can switch between."
    >
      <div className="space-y-6">
        <section className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
          <div>
            <h2 className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Default prompt for all profiles
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Every profile publishes this prompt to its ElevenLabs agent, plus its own
              identity and extra instructions.
            </p>
          </div>
          <Textarea
            value={defaultPrompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={10}
            className="font-mono text-xs"
            placeholder="Loading default prompt…"
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="min-h-11 sm:w-auto"
              onClick={() => promptMut.mutate(defaultPrompt)}
              disabled={promptMut.isPending || settings.isLoading}
            >
              <Save className="mr-1.5 h-4 w-4" />
              {promptMut.isPending ? "Saving & syncing…" : "Save & sync to ElevenLabs"}
            </Button>
            <Button
              variant="secondary"
              className="min-h-11 sm:w-auto"
              onClick={() => setPrompt(settings.data?.defaultPrompt ?? "")}
              disabled={settings.isLoading}
            >
              Reset to platform default
            </Button>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Built in
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {builtins.map((c) => (
              <li
                key={c.id}
                className="rounded-2xl border border-border/60 bg-card/60 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Contact className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.role}</div>
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5" />
                    <span className="truncate">{c.phoneDisplay}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5" />
                    <span className="truncate">{c.email}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Your profiles
            </h2>
            <Button
              size="sm"
              variant={adding ? "secondary" : "default"}
              className="min-h-10"
              onClick={() => setAdding((o) => !o)}
            >
              {adding ? (
                <>
                  <X className="mr-1.5 h-4 w-4" /> Cancel
                </>
              ) : (
                <>
                  <Plus className="mr-1.5 h-4 w-4" /> New profile
                </>
              )}
            </Button>
          </div>

          {adding && (
            <form
              className="space-y-3 rounded-2xl border border-border/60 bg-card p-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.name.trim()) {
                  toast.error("Name is required");
                  return;
                }
                createMut.mutate(draft);
              }}
            >
              <DraftFields value={draft} onChange={setDraft} voices={voices.data ?? []} />
              <Button
                type="submit"
                className="min-h-11 w-full sm:w-auto"
                disabled={createMut.isPending}
              >
                <Save className="mr-1.5 h-4 w-4" /> Save profile
              </Button>
            </form>
          )}

          {profiles.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading profiles…</p>
          ) : rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
              No custom profiles yet. Add one to give your assistant another identity to
              use.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {rows.map((row) => {
                const editing = editingId === row.id;
                return (
                  <li
                    key={row.id}
                    className="rounded-2xl border border-border/60 bg-card p-4"
                  >
                    {editing ? (
                      <form
                        className="space-y-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!editDraft.name.trim()) {
                            toast.error("Name is required");
                            return;
                          }
                          updateMut.mutate({ ...editDraft, id: row.id });
                        }}
                      >
                        <DraftFields
                          value={editDraft}
                          onChange={setEditDraft}
                          voices={voices.data ?? []}
                          onImportPrompt={
                            row.agent_id
                              ? () => importMut.mutate(row.id)
                              : undefined
                          }
                          importing={importMut.isPending}
                        />
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Button
                            type="submit"
                            className="min-h-11 flex-1"
                            disabled={updateMut.isPending}
                          >
                            <Save className="mr-1.5 h-4 w-4" /> Save
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-11 flex-1"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-start gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                            <Contact className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{row.name}</div>
                            <div className="truncate text-xs text-muted-foreground">
                              {row.role || "Custom contact profile"}
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 space-y-1 text-sm text-muted-foreground">
                          {row.phone && (
                            <a
                              href={`tel:${row.phone}`}
                              className="flex min-h-10 items-center gap-2 hover:text-foreground"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              <span className="truncate">{formatPhone(row.phone)}</span>
                            </a>
                          )}
                          {row.email && (
                            <a
                              href={`mailto:${row.email}`}
                              className="flex min-h-10 items-center gap-2 hover:text-foreground"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span className="truncate">{row.email}</span>
                            </a>
                          )}
                        </div>
                        <div className="mt-3 flex gap-2">
                          <Button
                            variant="secondary"
                            className="min-h-10 flex-1"
                            onClick={() => {
                              setEditingId(row.id);
                              setEditDraft({
                                name: row.name,
                                role: row.role ?? "",
                                phone: row.phone ?? "",
                                email: row.email ?? "",
                                agentId: row.agent_id ?? "",
                                voiceId: row.voice_id ?? "",
                                firstMessage: row.first_message ?? "",
                                promptExtra: row.prompt_extra ?? "",
                                promptOverride:
                                  (row as any).prompt_override ?? "",
                              });
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            className="min-h-10 text-destructive"
                            aria-label={`Delete ${row.name}`}
                            onClick={() => deleteMut.mutate(row.id)}
                            disabled={deleteMut.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </PageShell>
  );
}

function DraftFields({
  value,
  onChange,
  voices,
  onImportPrompt,
  importing,
}: {
  value: Draft;
  onChange: (d: Draft) => void;
  voices: { voice_id: string; name: string }[];
  onImportPrompt?: () => void;
  importing?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5 sm:col-span-2">
        <Label>Name</Label>
        <Input
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          placeholder="e.g. Morgan"
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label>Role</Label>
        <Input
          value={value.role}
          onChange={(e) => onChange({ ...value, role: e.target.value })}
          placeholder="e.g. Scheduling desk"
        />
      </div>
      <div className="space-y-1.5">
        <Label>Phone</Label>
        <Input
          type="tel"
          inputMode="tel"
          value={value.phone}
          onChange={(e) => onChange({ ...value, phone: e.target.value })}
          placeholder="+18175338844"
        />
      </div>
      <div className="space-y-1.5">
        <Label>Email</Label>
        <Input
          type="email"
          inputMode="email"
          value={value.email}
          onChange={(e) => onChange({ ...value, email: e.target.value })}
          placeholder="name@example.com"
        />
      </div>
      <div className="space-y-1.5">
        <Label>ElevenLabs agent ID</Label>
        <Input
          value={value.agentId}
          onChange={(e) => onChange({ ...value, agentId: e.target.value })}
          placeholder="agent_…"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Voice</Label>
        {voices.length ? (
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={value.voiceId}
            onChange={(e) => onChange({ ...value, voiceId: e.target.value })}
          >
            <option value="">Keep the agent’s current voice</option>
            {voices.map((v) => (
              <option key={v.voice_id} value={v.voice_id}>
                {v.name}
              </option>
            ))}
          </select>
        ) : (
          <Input
            value={value.voiceId}
            onChange={(e) => onChange({ ...value, voiceId: e.target.value })}
            placeholder="voice id"
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label>Greeting</Label>
        <Input
          value={value.firstMessage}
          onChange={(e) => onChange({ ...value, firstMessage: e.target.value })}
          placeholder="Hi, this is Morgan — how can I help?"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label>Extra prompt instructions for this profile</Label>
        <Textarea
          rows={5}
          className="font-mono text-xs"
          value={value.promptExtra}
          onChange={(e) => onChange({ ...value, promptExtra: e.target.value })}
          placeholder="Anything specific this profile should always do…"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>This profile’s own full prompt</Label>
          <div className="flex gap-2">
            {onImportPrompt && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="min-h-9"
                onClick={onImportPrompt}
                disabled={importing}
              >
                <Download className="mr-1.5 h-4 w-4" />
                {importing ? "Importing…" : "Import live prompt"}
              </Button>
            )}
            {value.promptOverride.trim() && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-9"
                onClick={() => onChange({ ...value, promptOverride: "" })}
              >
                Revert to shared default
              </Button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {value.promptOverride.trim()
            ? `Using this profile’s own prompt (${value.promptOverride.trim().length.toLocaleString()} characters) instead of your shared default.`
            : "Empty means this profile uses your shared default prompt."}
        </p>
        <Textarea
          rows={8}
          className="font-mono text-xs"
          value={value.promptOverride}
          onChange={(e) => onChange({ ...value, promptOverride: e.target.value })}
          placeholder="Import from ElevenLabs, or paste a full prompt for this profile only…"
        />
      </div>
    </div>
  );
}
