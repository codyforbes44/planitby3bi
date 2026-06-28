import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useConversation, ConversationProvider } from "@elevenlabs/react";
import { useServerFn } from "@tanstack/react-start";
import { getElevenLabsToken } from "@/lib/elevenlabs.functions";
import { useVault } from "@/stores/vault";
import { Mic, MicOff, X, PhoneOff, Loader2, AudioLines } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * Global floating AI bubble. Wraps the ElevenLabs voice agent and
 * registers in-app client tools (navigation, vault, toasts, refresh).
 * Replaces the old text-only Assistant page.
 */
export function AiBubble() {
  return (
    <ConversationProvider>
      <AiBubbleBody />
    </ConversationProvider>
  );
}

function AiBubbleBody() {
  const [open, setOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [transcript, setTranscript] = useState<{ role: "user" | "agent"; text: string; id: string }[]>([]);
  const [activity, setActivity] = useState<string[]>([]);
  const [muted, setMuted] = useState(false);

  const navigate = useNavigate();
  const qc = useQueryClient();
  const vault = useVault();
  const getToken = useServerFn(getElevenLabsToken);
  const wasConnected = useRef(false);

  const conversation = useConversation({
    clientTools: {
      navigate: ({ to }: { to: string }) => {
        const dest = String(to || "/").trim();
        navigate({ to: dest as any }).catch(() => {});
        setActivity((a) => [`\u2192 navigated to ${dest}`, ...a].slice(0, 8));
        return "navigated";
      },
      open_vault: () => { navigate({ to: "/vault" }); vault.unlock(); return "vault opened"; },
      close_vault: () => { vault.lock(); return "vault closed"; },
      show_toast: ({ title, message }: { title: string; message?: string }) => {
        toast(title, { description: message });
        return "shown";
      },
      refresh_data: () => { qc.invalidateQueries(); return "refreshed"; },
    },
    onConnect: () => { wasConnected.current = true; },
    onDisconnect: () => {
      if (wasConnected.current) toast("Voice agent ended");
      wasConnected.current = false;
    },
    onMessage: (msg: any) => {
      if (msg?.type === "user_transcript") {
        const t = msg.user_transcription_event?.user_transcript;
        if (t) setTranscript((m) => [...m, { role: "user", text: t, id: crypto.randomUUID() }]);
        // Signal user activity so the agent yields to barge-in cleanly.
        try { (conversation as any).sendUserActivity?.(); } catch {}
      } else if (msg?.type === "agent_response") {
        const t = msg.agent_response_event?.agent_response;
        if (t) setTranscript((m) => [...m, { role: "agent", text: t, id: crypto.randomUUID() }]);
      } else if (msg?.type === "client_tool_call") {
        setActivity((a) => [`tool: ${msg.client_tool_call?.tool_name}`, ...a].slice(0, 8));
      } else if (msg?.type === "agent_tool_response") {
        setActivity((a) => [`done: ${msg.tool_name ?? "tool"}`, ...a].slice(0, 8));
      }
    },
    onError: (err: any) => {
      toast.error("Voice agent error", { description: err?.message ?? String(err) });
    },
  });

  const status = conversation.status as "connected" | "disconnected" | string;
  const isSpeaking = conversation.isSpeaking;

  const start = useCallback(async () => {
    setConnecting(true);
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const { token, userId, isAdmin, email } = await getToken({});
      await conversation.startSession({
        conversationToken: token,
        connectionType: "webrtc",
        // Inject the signed-in user's id so every tool call carries the
        // correct user_id without the agent having to invent one.
        dynamicVariables: {
          user_id: userId,
          user_email: email ?? "",
          is_admin: isAdmin ? "true" : "false",
          access_level: isAdmin ? "admin" : "user",
          // Threaded into every tool webhook payload so admin/voice logs
          // can correlate tool calls back to one conversation.
          conversation_id: crypto.randomUUID(),
        },
      } as any);
    } catch (e: any) {
      toast.error("Couldn\u2019t start voice", { description: e?.message ?? String(e) });
    } finally {
      setConnecting(false);
    }
  }, [conversation, getToken]);

  const stop = useCallback(async () => {
    await conversation.endSession();
    setTranscript([]);
  }, [conversation]);

  useEffect(() => {
    try { void (conversation.setVolume({ volume: muted ? 0 : 1 } as any) as any); } catch {}
  }, [muted, conversation]);

  const recent = transcript.slice(-6);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105 active:scale-95",
          "bottom-20 md:bottom-6",
          status === "connected" && "ring-4 ring-primary/30",
        )}
        aria-label={open ? "Close assistant" : "Open voice assistant"}
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        {status === "connected"
          ? (isSpeaking ? <AudioLines className="h-6 w-6 animate-pulse" /> : <Mic className="h-6 w-6" />)
          : <Mic className="h-6 w-6" />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Voice assistant"
          className={cn(
            "fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/95 shadow-2xl backdrop-blur paper",
            "right-4 bottom-36 w-[min(96vw,360px)] h-[min(70vh,520px)] md:bottom-24",
          )}
        >
          <header className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <div>
              <div className="font-serif text-base">plan.It voice</div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                {status === "connected"
                  ? (isSpeaking ? "speaking\u2026" : "listening\u2026")
                  : connecting ? "connecting\u2026" : "ready"}
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {recent.length === 0 ? (
              <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">
                <div>
                  <p className="font-serif text-base text-foreground">Hi. Talk to plan.It.</p>
                  <p className="mt-1">Try: \u201cWhat\u2019s due this week?\u201d, \u201cAdd milk to grocery,\u201d \u201cOpen the vault.\u201d</p>
                </div>
              </div>
            ) : (
              <ul className="space-y-3 text-sm">
                {recent.map((m) => (
                  <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                    {m.role === "user" ? (
                      <span className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-3 py-1.5 text-primary-foreground">
                        {m.text}
                      </span>
                    ) : (
                      <span className="whitespace-pre-wrap text-foreground">{m.text}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {activity.length > 0 && (
              <details className="mt-4 text-xs text-muted-foreground">
                <summary className="cursor-pointer">Activity</summary>
                <ul className="mt-1 space-y-0.5">
                  {activity.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </details>
            )}
          </div>

          <footer className="flex items-center justify-between gap-2 border-t border-border/60 px-3 py-3">
            {status !== "connected" ? (
              <button
                onClick={start}
                disabled={connecting}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-primary py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
              >
                {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                {connecting ? "Connecting\u2026" : "Start"}
              </button>
            ) : (
              <>
                <button
                  onClick={() => setMuted((m) => !m)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground"
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  onClick={stop}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-destructive py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90"
                >
                  <PhoneOff className="h-4 w-4" /> End
                </button>
              </>
            )}
          </footer>
        </div>
      )}
    </>
  );
}

/** Render only on authed routes via the layout. */
export function AiBubbleSlot() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (path === "/auth") return null;
  return <AiBubble />;
}