import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, RotateCcw, Save, Trash2, Wand2 } from "lucide-react";
import { describeTool } from "@/lib/agent-catalog";
import {
  EMPTY_AGENT_SETTINGS,
  TONE_OPTIONS,
  VERBOSITY_OPTIONS,
  groupedTools,
  isSlackBlocked,
  type AgentSettings,
} from "@/lib/agent-settings";
import {
  createAgentKnowledge,
  deleteAgentKnowledge,
  getAgentSettings,
  saveAgentSettings,
  updateAgentKnowledge,
} from "@/lib/agent-settings.functions";

export const Route = createFileRoute("/_authenticated/agent-studio")({
  head: () => ({
    meta: [
      { title: "Agent studio — plan.It" },
      {
        name: "description",
        content:
          "Customize your plan.It assistant: system prompt, personality, enabled tools, knowledge base resources and custom variables.",
      },
      { property: "og:title", content: "Agent studio — plan.It" },
      {
        property: "og:description",
        content: "Edit your assistant's prompt, personality, tools and knowledge base.",
      },
    ],
  }),
  component: AgentStudioPage,
});

type VarRow = { key: string; value: string };

function AgentStudioPage() {
  const qc = useQueryClient();
  const load = useServerFn(getAgentSettings);
  const save = useServerFn(saveAgentSettings);
  const addNote = useServerFn(createAgentKnowledge);
  const editNote = useServerFn(updateAgentKnowledge);
  const dropNote = useServerFn(deleteAgentKnowledge);

  const config = useQuery({ queryKey: ["agent-settings"], queryFn: () => load({}) });

  const [form, setForm] = useState<AgentSettings>(EMPTY_AGENT_SETTINGS);
  const [vars, setVars] = useState<VarRow[]>([]);
  const [overrideOn, setOverrideOn] = useState(false);

  useEffect(() => {
    if (!config.data) return;
    setForm(config.data.settings);
    setVars(Object.entries(config.data.settings.variables ?? {}).map(([key, value]) => ({ key, value })));
    setOverrideOn(Boolean(config.data.settings.prompt_override));
  }, [config.data]);

  const groups = useMemo(() => groupedTools(), []);
  const disabled = new Set(form.disabled_tools);

  const persist = useMutation({
    mutationFn: (patch: Partial<AgentSettings>) =>
      save({
        data: {
          ...form,
          ...patch,
          variables: Object.fromEntries(
            vars.filter((v) => v.key.trim()).map((v) => [v.key.trim(), v.value]),
          ),
        } as never,
      }),
    onSuccess: () => {
      toast.success("Assistant updated — voice, chat and Slack now use it");
      qc.invalidateQueries({ queryKey: ["agent-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const set = <K extends keyof AgentSettings>(key: K, value: AgentSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleTool = (tool: string) => {
    const next = new Set(form.disabled_tools);
    if (next.has(tool)) next.delete(tool);
    else next.add(tool);
    set("disabled_tools", Array.from(next));
  };

  const noteMutation = useMutation({
    mutationFn: async (op:
      | { type: "create" }
      | { type: "update"; id: string; title?: string; content?: string; enabled?: boolean }
      | { type: "delete"; id: string }) => {
      if (op.type === "create") return addNote({ data: { title: "New resource", content: "" } });
      if (op.type === "delete") return dropNote({ data: { id: op.id } });
      const { type, ...patch } = op;
      return editNote({ data: patch as never });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agent-settings"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const knowledge = config.data?.knowledge ?? [];

  return (
    <PageShell
      title="Agent studio"
      subtitle="Everything your assistant knows and says — shared by voice, chat, email and Slack."
      action={
        <Button size="sm" onClick={() => persist.mutate({})} disabled={persist.isPending}>
          <Save className="mr-1.5 h-4 w-4" />
          Save
        </Button>
      }
    >
      {config.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your assistant…</p>
      ) : (
        <Tabs defaultValue="personality" className="w-full">
          <TabsList className="mb-4 flex w-full flex-wrap justify-start gap-1 sm:w-auto">
            <TabsTrigger value="personality">Personality</TabsTrigger>
            <TabsTrigger value="prompt">System prompt</TabsTrigger>
            <TabsTrigger value="tools">
              Tools
              <Badge variant="secondary" className="ml-1.5">
                {config.data?.toolCounts.voice ?? 0}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="knowledge">
              Knowledge
              <Badge variant="secondary" className="ml-1.5">{knowledge.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="variables">Variables</TabsTrigger>
          </TabsList>

          {/* Personality */}
          <TabsContent value="personality" className="space-y-4">
            <Card className="space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="persona">Assistant name</Label>
                  <Input
                    id="persona"
                    placeholder="Jessica"
                    value={form.persona_name ?? ""}
                    onChange={(e) => set("persona_name", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="greeting">Opening line</Label>
                  <Input
                    id="greeting"
                    placeholder="Hi — I've loaded your day. What's first?"
                    value={form.first_message ?? ""}
                    onChange={(e) => set("first_message", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Tone</Label>
                  <Select
                    value={form.tone ?? ""}
                    onValueChange={(v) => set("tone", v)}
                  >
                    <SelectTrigger><SelectValue placeholder="Default" /></SelectTrigger>
                    <SelectContent>
                      {TONE_OPTIONS.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Answer length</Label>
                  <Select
                    value={form.verbosity ?? ""}
                    onValueChange={(v) => set("verbosity", v)}
                  >
                    <SelectTrigger><SelectValue placeholder="Default" /></SelectTrigger>
                    <SelectContent>
                      {VERBOSITY_OPTIONS.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="personality">Personality notes</Label>
                <Textarea
                  id="personality"
                  rows={4}
                  placeholder="Call me Cody. Skip pleasantries in the morning. Always flag anything overdue first."
                  value={form.personality ?? ""}
                  onChange={(e) => set("personality", e.target.value)}
                />
              </div>
            </Card>
          </TabsContent>

          {/* System prompt */}
          <TabsContent value="prompt" className="space-y-4">
            <Card className="space-y-3 p-4">
              <div className="space-y-1.5">
                <Label htmlFor="extra">Additional instructions</Label>
                <p className="text-xs text-muted-foreground">
                  Appended to the built-in prompt on every channel. Best place for house rules.
                </p>
                <Textarea
                  id="extra"
                  rows={6}
                  className="font-mono text-xs"
                  value={form.prompt_extra ?? ""}
                  onChange={(e) => set("prompt_extra", e.target.value)}
                />
              </div>
            </Card>

            <Card className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Label htmlFor="override-toggle">Replace the base prompt</Label>
                  <p className="text-xs text-muted-foreground">
                    Advanced. Your text fully replaces the built-in instructions (tool rules included).
                  </p>
                </div>
                <Switch
                  id="override-toggle"
                  checked={overrideOn}
                  onCheckedChange={(on) => {
                    setOverrideOn(on);
                    if (!on) set("prompt_override", null);
                    else if (!form.prompt_override)
                      set("prompt_override", config.data?.defaultPrompt ?? "");
                  }}
                />
              </div>
              {overrideOn && (
                <>
                  <Textarea
                    rows={14}
                    className="font-mono text-xs"
                    value={form.prompt_override ?? ""}
                    onChange={(e) => set("prompt_override", e.target.value)}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => set("prompt_override", config.data?.defaultPrompt ?? "")}
                  >
                    <RotateCcw className="mr-1.5 h-4 w-4" />
                    Reset to built-in prompt
                  </Button>
                </>
              )}
            </Card>

            <Card className="space-y-2 p-4">
              <div className="flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-muted-foreground" />
                <Label>Live preview (voice)</Label>
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-muted/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
                {config.data?.composed.voice}
              </pre>
              <p className="text-xs text-muted-foreground">
                Save to refresh. Slack uses the same text plus its privacy rules.
              </p>
            </Card>
          </TabsContent>

          {/* Tools */}
          <TabsContent value="tools" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Turn off anything you never want the assistant to do. Vault, call and admin tools are
              always blocked over Slack regardless of these switches.
            </p>
            {groups.map((group) => (
              <Card key={group.label} className="p-4">
                <h2 className="mb-3 text-sm font-medium">{group.label}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {group.tools.map((tool) => (
                    <div key={tool} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code className="truncate text-xs">{tool}</code>
                          {isSlackBlocked(tool) && (
                            <Badge variant="outline" className="text-[10px]">voice only</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {describeTool(tool)}
                        </p>
                      </div>
                      <Switch
                        checked={!disabled.has(tool)}
                        onCheckedChange={() => toggleTool(tool)}
                        aria-label={tool}
                      />
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </TabsContent>

          {/* Knowledge */}
          <TabsContent value="knowledge" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Reference material the assistant reads on every channel.
              </p>
              <Button size="sm" variant="outline" onClick={() => noteMutation.mutate({ type: "create" })}>
                <Plus className="mr-1.5 h-4 w-4" />
                Add
              </Button>
            </div>
            {knowledge.length === 0 && (
              <p className="text-sm text-muted-foreground">No resources yet.</p>
            )}
            {knowledge.map((k) => (
              <KnowledgeCard
                key={k.id}
                row={k}
                onSave={(title, content) =>
                  noteMutation.mutate({ type: "update", id: k.id, title, content })
                }
                onToggle={(enabled) => noteMutation.mutate({ type: "update", id: k.id, enabled })}
                onDelete={() => noteMutation.mutate({ type: "delete", id: k.id })}
              />
            ))}
          </TabsContent>

          {/* Variables */}
          <TabsContent value="variables" className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Facts the assistant should always know — account nicknames, working hours, who's who.
            </p>
            <Card className="space-y-3 p-4">
              {vars.map((row, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                  <Input
                    placeholder="Key (e.g. work hours)"
                    value={row.key}
                    onChange={(e) =>
                      setVars((v) => v.map((r, j) => (j === i ? { ...r, key: e.target.value } : r)))
                    }
                  />
                  <Input
                    placeholder="Value"
                    value={row.value}
                    onChange={(e) =>
                      setVars((v) => v.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove variable"
                    onClick={() => setVars((v) => v.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVars((v) => [...v, { key: "", value: "" }])}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add variable
              </Button>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </PageShell>
  );
}

function KnowledgeCard({
  row,
  onSave,
  onToggle,
  onDelete,
}: {
  row: { id: string; title: string; content: string; enabled: boolean };
  onSave: (title: string, content: string) => void;
  onToggle: (enabled: boolean) => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(row.title);
  const [content, setContent] = useState(row.content);
  const dirty = title !== row.title || content !== row.content;
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1" />
        <Switch checked={row.enabled} onCheckedChange={onToggle} aria-label="Enabled" />
        <Button variant="ghost" size="icon" aria-label="Delete resource" onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      <Textarea
        rows={6}
        className="text-xs"
        placeholder="Paste the details you want your assistant to remember…"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <Button size="sm" disabled={!dirty} onClick={() => onSave(title, content)}>
        <Save className="mr-1.5 h-4 w-4" />
        Save resource
      </Button>
    </Card>
  );
}
