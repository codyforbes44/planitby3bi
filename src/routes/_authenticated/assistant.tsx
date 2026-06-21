import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, ArrowUp } from "lucide-react";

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

  const { messages, sendMessage, status } = useChat({
    id: "assistant",
    messages: [] as UIMessage[],
    transport,
  });

  const [draft, setDraft] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const send = () => {
    const t = draft.trim();
    if (!t || status === "submitted" || status === "streaming") return;
    sendMessage({ text: t });
    setDraft("");
  };

  const suggestions = [
    "What should I focus on today?",
    "Which pawn items are most urgent?",
    "Summarize my expenses this month.",
  ];

  return (
    <div className="mx-auto flex h-[calc(100vh-3rem)] w-full max-w-3xl flex-col px-6">
      <div className="py-6">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" /> Assistant
        </div>
        <h1 className="font-serif text-3xl mt-1">How can I help?</h1>
      </div>

      <div ref={scrollerRef} className="flex-1 overflow-y-auto pb-4">
        {messages.length === 0 && (
          <div className="space-y-2">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => sendMessage({ text: s })}
                className="block w-full rounded-lg border border-border/60 bg-card/70 px-4 py-3 text-left text-sm hover:border-primary/40 transition paper"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-5">
          {messages.map((m) => {
            const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
            if (m.role === "user") {
              return (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm text-primary-foreground">
                    {text}
                  </div>
                </div>
              );
            }
            return (
              <div key={m.id} className="prose prose-sm max-w-none text-foreground whitespace-pre-wrap leading-relaxed">
                {text || (status === "streaming" ? "…" : "")}
              </div>
            );
          })}
          {status === "submitted" && (
            <div className="text-sm text-muted-foreground italic">Thinking…</div>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); send(); }}
        className="mb-6 flex items-end gap-2 rounded-2xl border border-border/60 bg-card p-3 paper"
      >
        <Textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
          }}
          placeholder="Ask anything, or paste a brain-dump…"
          rows={1}
          className="min-h-0 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 px-1"
        />
        <Button type="submit" size="icon" disabled={!draft.trim() || status === "submitted" || status === "streaming"}>
          <ArrowUp className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}