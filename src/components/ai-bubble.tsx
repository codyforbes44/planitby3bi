import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useConversation, ConversationProvider } from "@elevenlabs/react";
import { useServerFn } from "@tanstack/react-start";
import { getElevenLabsToken, unlockVoiceVault, endVoiceSession } from "@/lib/elevenlabs.functions";
import { useVault } from "@/stores/vault";
import {
  Mic, X, PhoneOff, Loader2, AudioLines, Volume2, VolumeX, Send,
  ThumbsUp, ThumbsDown, Users, MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { AvatarStage } from "@/components/avatar/avatar-stage";
import { LooksPicker } from "@/components/avatar/looks-picker";
import { getLook, readStoredLookId, storeLookId } from "@/components/avatar/looks";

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
  const [textMode, setTextMode] = useState(false);
  const [draft, setDraft] = useState("");
  // Shown when the server says a vault PIN is required to grant the voice
  // session private-read access.
  const [pinPrompt, setPinPrompt] = useState(false);
  const [pin, setPin] = useState("");
  const [lookId, setLookId] = useState<string>(() => readStoredLookId());
  const [showLooks, setShowLooks] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [feedback, setFeedback] = useState<null | boolean>(null);
  const look = getLook(lookId);

  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const qc = useQueryClient();
  const vault = useVault();
  const getToken = useServerFn(getElevenLabsToken);
  const unlockVault = useServerFn(unlockVoiceVault);
  const endSession = useServerFn(endVoiceSession);
  const wasConnected = useRef(false);
  const sessionToken = useRef<string | null>(null);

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
      /**
       * Grants the server-side session temporary permission to read private
       * items. Only possible once the user has unlocked the vault on screen,
       * so a leaked webhook secret can never reach private data.
       */
      unlock_private_access: async () => {
        if (!sessionToken.current) return "denied: no active session";
        try {
          const res = await unlockVault({ data: { sessionToken: sessionToken.current } });
          if (!res.ok) {
            setPinPrompt(true);
            return "denied: a vault PIN is required — the user has been asked to enter it on screen";
          }
          setActivity((a) => ["private access unlocked (15 min)", ...a].slice(0, 8));
          return `private access unlocked for ${res.minutes} minutes`;
        } catch {
          return "denied: could not unlock";
        }
      },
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
        const failed = msg?.tool_has_been_called === false || msg?.is_error === true;
        setActivity((a) => [`${failed ? "failed" : "done"}: ${msg.tool_name ?? "tool"}`, ...a].slice(0, 8));
      }
    },
    onError: (err: any) => {
      toast.error("Voice agent error", { description: err?.message ?? String(err) });
    },
  });

  const status = conversation.status as "connected" | "disconnected" | string;
  const isSpeaking = conversation.isSpeaking;
  const getOutputFrequency = useCallback(
    () => (conversation as any).getOutputByteFrequencyData?.() as Uint8Array | undefined,
    [conversation],
  );

  // Keep the agent aware of where the user is in the app without speaking.
  useEffect(() => {
    if (status !== "connected") return;
    try {
      (conversation as any).sendContextualUpdate?.(
        `The user is now viewing the ${pathname} page in plan.It.`,
      );
    } catch {
      /* non-fatal */
    }
  }, [pathname, status, conversation]);

  const start = useCallback(async (opts?: { text?: boolean }) => {
    setConnecting(true);
    try {
      const wantText = !!opts?.text;
      if (!wantText) {
        try {
          await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          setTextMode(true);
          toast("Microphone unavailable", { description: "Switched to typing mode." });
          setConnecting(false);
          return;
        }
      }
      const { token, userId, isAdmin, email, sessionToken: st, conversationId } = await getToken({});
      sessionToken.current = st;
      const base = {
        conversationToken: token,
        connectionType: "webrtc" as const,
        // The session token is what authorizes every tool call server-side;
        // user_id is informational only.
        dynamicVariables: {
          session_token: st,
          user_id: userId,
          user_email: email ?? "",
          is_admin: isAdmin ? "true" : "false",
          access_level: isAdmin ? "admin" : "user",
          // Threaded into every tool webhook payload so admin/voice logs
          // can correlate tool calls back to one conversation.
          conversation_id: conversationId,
          assistant_name: look.name,
          assistant_role: look.role,
        },
      };
      // Voice/persona overrides only apply when enabled on the agent; retry
      // without them so a locked-down agent still connects.
      try {
        await conversation.startSession({
          ...base,
          overrides: {
            tts: { voiceId: look.voiceId },
            agent: { prompt: { prompt: look.persona } },
          },
        } as any);
      } catch {
        await conversation.startSession(base as any);
      }
    } catch (e: any) {
      toast.error("Couldn\u2019t start voice", { description: e?.message ?? String(e) });
    } finally {
      setConnecting(false);
    }
  }, [conversation, getToken, look]);

  const stop = useCallback(async () => {
    await conversation.endSession();
    const st = sessionToken.current;
    sessionToken.current = null;
    if (st) { try { await endSession({ data: { sessionToken: st } }); } catch {} }
    setTranscript([]);
    setFeedback(null);
  }, [conversation, endSession]);

  // Never leave a live microphone behind when the panel unmounts or the tab
  // goes away.
  useEffect(() => {
    const teardown = () => {
      try { void conversation.endSession(); } catch {}
      const st = sessionToken.current;
      sessionToken.current = null;
      if (st) { try { void endSession({ data: { sessionToken: st } }); } catch {} }
    };
    window.addEventListener("pagehide", teardown);
    return () => {
      window.removeEventListener("pagehide", teardown);
      teardown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try { void (conversation.setVolume({ volume: muted ? 0 : 1 } as any) as any); } catch {}
  }, [muted, conversation]);

  const send = useCallback(() => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setTranscript((m) => [...m, { role: "user", text, id: crypto.randomUUID() }]);
    try { (conversation as any).sendUserMessage?.(text); } catch {}
  }, [draft, conversation]);

  const recent = transcript.slice(-6);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "fixed right-4 z-40 grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105 active:scale-95",
          "bottom-20 md:bottom-6",
          status === "connected" && "ring-4 ring-primary/30",
        )}
        aria-label={open ? "Close assistant" : `Open ${look.name}, your voice assistant`}
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <img src={look.frames.closed} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
        <span className="relative grid h-full w-full place-items-center bg-foreground/35 text-primary-foreground">
          {status === "connected"
            ? (isSpeaking ? <AudioLines className="h-5 w-5 animate-pulse" /> : <Mic className="h-5 w-5" />)
            : <Mic className="h-5 w-5" />}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Voice assistant"
          className={cn(
            "fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/95 shadow-2xl backdrop-blur paper",
            "right-4 bottom-36 w-[min(96vw,360px)] h-[min(80vh,600px)] md:bottom-24",
          )}
        >
          <header className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
            <div className="min-w-0">
              <div className="truncate font-serif text-base">{look.name}</div>
              <div className="truncate text-[10px] uppercase tracking-widest text-muted-foreground">
                {status === "connected"
                  ? (isSpeaking ? "speaking\u2026" : "listening\u2026")
                  : connecting ? "connecting\u2026" : look.role}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => { setShowLooks((s) => !s); setShowTranscript(false); }}
                aria-pressed={showLooks}
                className={cn("grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground", showLooks && "bg-muted text-foreground")}
                aria-label="Change look"
                title="Change look"
              >
                <Users className="h-4 w-4" />
              </button>
              <button
                onClick={() => { setShowTranscript((s) => !s); setShowLooks(false); }}
                aria-pressed={showTranscript}
                className={cn("grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground", showTranscript && "bg-muted text-foreground")}
                aria-label="Show transcript"
                title="Transcript"
              >
                <MessageSquare className="h-4 w-4" />
              </button>
              <button onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {showLooks ? (
            <div className="flex-1 overflow-y-auto">
              <LooksPicker
                value={lookId}
                locked={status === "connected"}
                onChange={(id) => {
                  setLookId(id);
                  storeLookId(id);
                  if (status === "connected") {
                    toast("Look saved", { description: "The new voice starts on your next call." });
                  }
                }}
              />
            </div>
          ) : showTranscript ? (
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {transcript.length === 0 ? (
                <p className="text-sm text-muted-foreground">No transcript yet.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {transcript.map((m) => (
                    <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                      {m.role === "user" ? (
                        <span className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-3 py-1.5 text-primary-foreground">{m.text}</span>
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
          ) : (
          <div className="flex flex-1 flex-col items-center overflow-y-auto px-4 py-4">
            <AvatarStage
              look={look}
              speaking={isSpeaking}
              connected={status === "connected"}
              getFrequency={getOutputFrequency}
            />
            <div className="mt-4 w-full text-center">
            {recent.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                <div>
                  <p className="font-serif text-base text-foreground">Hi, I\u2019m {look.name}.</p>
                  <p className="mt-1">Try: \u201cWhat\u2019s due this week?\u201d, \u201cAdd milk to grocery,\u201d \u201cOpen the vault.\u201d</p>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-sm text-foreground">{recent[recent.length - 1]?.text}</p>
            )}
            {activity[0] && (
              <p className="mt-2 truncate text-[11px] text-muted-foreground">{activity[0]}</p>
            )}
            {status === "connected" && (
              <div className="mt-3 flex items-center justify-center gap-2">
                <button
                  onClick={() => { setFeedback(true); try { (conversation as any).sendFeedback?.(true); } catch {} }}
                  aria-label="Helpful"
                  className={cn("grid h-8 w-8 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground", feedback === true && "border-primary text-primary")}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => { setFeedback(false); try { (conversation as any).sendFeedback?.(false); } catch {} }}
                  aria-label="Not helpful"
                  className={cn("grid h-8 w-8 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground", feedback === false && "border-destructive text-destructive")}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            </div>
          </div>
          )}

          {pinPrompt && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sessionToken.current) return;
                const res = await unlockVault({ data: { sessionToken: sessionToken.current, pin } });
                setPin("");
                if (res.ok) {
                  setPinPrompt(false);
                  vault.unlock();
                  setActivity((a) => ["private access unlocked (15 min)", ...a].slice(0, 8));
                  toast.success("Private access unlocked for this call");
                } else {
                  toast.error("Incorrect vault PIN");
                }
              }}
              className="flex items-center gap-2 border-t border-border/60 bg-muted/40 px-3 py-2"
            >
              <label htmlFor="voice-pin" className="text-xs text-muted-foreground">
                Vault PIN
              </label>
              <input
                id="voice-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="min-w-0 flex-1 rounded-full border border-border/60 bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
              />
              <button type="submit" className="rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                Unlock
              </button>
              <button
                type="button"
                onClick={() => { setPinPrompt(false); setPin(""); }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
            </form>
          )}

          <footer className="flex items-center justify-between gap-2 border-t border-border/60 px-3 py-3">
            {status !== "connected" ? (
              <div className="flex flex-1 flex-col gap-2">
                <button
                  onClick={() => start()}
                  disabled={connecting}
                  className="flex items-center justify-center gap-2 rounded-full bg-primary py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                >
                  {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                  {connecting ? "Connecting\u2026" : "Start voice"}
                </button>
                <button
                  onClick={() => { setTextMode(true); void start({ text: true }); }}
                  disabled={connecting}
                  className="text-xs text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
                >
                  Type instead
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={() => setMuted((m) => !m)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground"
                  aria-label={muted ? "Unmute assistant voice" : "Mute assistant voice"}
                  title={muted ? "Unmute assistant voice" : "Mute assistant voice"}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                {textMode && (
                  <form
                    onSubmit={(e) => { e.preventDefault(); send(); }}
                    className="flex flex-1 items-center gap-1"
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Type a request\u2026"
                      aria-label="Message the assistant"
                      className="min-w-0 flex-1 rounded-full border border-border/60 bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                    <button type="submit" aria-label="Send" className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground">
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                )}
                <button
                  onClick={stop}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-full bg-destructive py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90",
                    textMode ? "px-3" : "flex-1",
                  )}
                >
                  <PhoneOff className="h-4 w-4" /> {textMode ? "" : "End"}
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