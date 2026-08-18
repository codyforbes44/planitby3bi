import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RotateCcw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { getAgentSettings, saveAgentSettings } from "@/lib/agent-settings.functions";

/**
 * Editor for the default system prompt shared by every agent profile.
 * Saving stores it as the user's prompt override and immediately pushes the
 * new prompt to their ElevenLabs voice agent.
 */
export function DefaultPromptEditor() {
  const qc = useQueryClient();
  const load = useServerFn(getAgentSettings);
  const save = useServerFn(saveAgentSettings);
  const [value, setValue] = useState<string | null>(null);

  const config = useQuery({
    queryKey: ["agent-settings"],
    queryFn: () => load({}),
    staleTime: 30_000,
  });

  const fallback = config.data?.defaultPrompt ?? "";
  const stored = config.data?.settings.prompt_override ?? null;

  useEffect(() => {
    if (config.data && value === null) setValue(stored ?? fallback);
  }, [config.data, stored, fallback, value]);

  const saveMut = useMutation({
    mutationFn: (prompt: string | null) => save({ data: { prompt_override: prompt } }),
    onSuccess: (res: any) => {
      toast.success("Default prompt saved", {
        description: res?.synced
          ? "Synced to your voice agent — all profiles use it now."
          : "Applied to chat, Slack and email; voice agent syncs shortly.",
      });
      qc.invalidateQueries({ queryKey: ["agent-settings"] });
    },
    onError: (e: any) => toast.error("Couldn’t save prompt", { description: e?.message }),
  });

  const current = value ?? "";
  const dirty = current.trim() !== (stored ?? fallback).trim();

  return (
    <section className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-medium">
            <Sparkles className="h-4 w-4 text-primary" /> Default prompt
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Base instructions every profile above speaks with. Edits sync to your
            ElevenLabs voice agent, the in-app chat, Slack and email.
          </p>
        </div>
        {stored ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] uppercase tracking-widest text-primary">
            Customized
          </span>
        ) : (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            Built in
          </span>
        )}
      </div>

      {config.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading prompt…</p>
      ) : (
        <>
          <Textarea
            value={current}
            onChange={(e) => setValue(e.target.value)}
            rows={12}
            spellCheck={false}
            className="font-mono text-xs leading-relaxed"
            aria-label="Default agent system prompt"
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="min-h-11 sm:w-auto"
              disabled={!dirty || saveMut.isPending}
              onClick={() => saveMut.mutate(current.trim() ? current : null)}
            >
              <Save className="mr-1.5 h-4 w-4" />
              {saveMut.isPending ? "Saving…" : "Save & sync"}
            </Button>
            <Button
              variant="secondary"
              className="min-h-11 sm:w-auto"
              disabled={saveMut.isPending}
              onClick={() => {
                setValue(fallback);
                saveMut.mutate(null);
              }}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" /> Restore built-in
            </Button>
          </div>
        </>
      )}
    </section>
  );
}