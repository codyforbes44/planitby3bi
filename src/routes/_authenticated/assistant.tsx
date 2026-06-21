import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, ArrowUp, Square } from "lucide-react";

export const Route = createFileRoute("/_authenticated/assistant")({
  head: () => ({ meta: [{ title: "Assistant — Atelier" }] }),
  component: AssistantPage,
});

function AssistantPage() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
  }, []);

  if (!token) {
    return <div className="p-10 text-sm text-muted-foreground">Loading…</div>;
  }
  return <Chat token={token} />;
}

function Chat({ token }: { token: string }) {
  const transport = useRef(
    new DefaultChatTransport({
      api: "/api/chat",
      headers: { Authorization: `Bearer ${token}` },
    }),
  ).current;

  const { messages, sendMessage, status, stop } = useChat({
    id: "assistant",
    messages: [] as UIMessage[],
    transport,
  });

  const [draft, setDraft] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 192) + "px";
  }, [draft]);

  const send = () => {
    const t = draft.trim();
    if (!t || busy) return;
    sendMessage({ text: t });
    setDraft("");
  };

  const suggestions = [
    "What should I focus on today?",
    "Which pawn items are most urgent?",
    "Summarize my expenses this month.",
  ];

  return (
    <div className="mx-auto flex h-[calc(100dvh-3.5rem-4rem)] w-full max-w-3xl flex-col px-4 sm:h-[calc(100dvh-3.5rem)] sm:px-6">
      <div className="py-5 sm:py-6">
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:text-xs">
          <Sparkles className="h-3.5 w-3.5 text-primary" /> Assistant
        </div>
        <h1 className="mt-1 font-serif text-2xl sm:text-3xl">How can I help?</h1>
      </div>

      <div ref={scrollerRef} className="flex-1 overflow-y-auto pb-4">
        {messages.length === 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-col sm:overflow-visible sm:px-0">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => sendMessage({ text: s })}
                className="shrink-0 snap-start rounded-lg border border-border/60 bg-card/70 px-4 py-3 text-left text-sm transition hover:border-primary/40 paper sm:w-full"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-4 sm:space-y-5">
          {messages.map((m) => {
            const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
            if (m.role === "user") {
              return (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm text-primary-foreground">
                    {text}
                  </div>
                </div>
              );
            }
            return (
              <div key={m.id} className="prose prose-sm max-w-none whitespace-pre-wrap leading-relaxed text-foreground">
                {text || (status === "streaming" ? "…" : "")}
              </div>
            );
          })}
          {status === "submitted" && (
            <div className="text-sm italic text-muted-foreground">Thinking…</div>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); send(); }}
        className="sticky bottom-0 mb-4 flex items-end gap-2 rounded-2xl border border-border/60 bg-card/95 p-2 backdrop-blur paper sm:mb-6"
        style={{ marginBottom: "max(env(safe-area-inset-bottom), 1rem)" }}
      >
        <Textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
          }}
          placeholder="Ask anything, or paste a brain-dump…"
          rows={1}
          className="min-h-11 resize-none border-0 bg-transparent px-2 shadow-none focus-visible:ring-0"
        />
        {busy ? (
          <Button type="button" size="icon" variant="outline" onClick={() => stop()} aria-label="Stop">
            <Square className="h-4 w-4" />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!draft.trim()} aria-label="Send">
            <ArrowUp className="h-4 w-4" />
          </Button>
        )}
      </form>
    </div>
  );
}