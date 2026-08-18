import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useConversation, ConversationProvider } from "@elevenlabs/react";
import { useServerFn } from "@tanstack/react-start";
import { getElevenLabsToken, unlockVoiceVault, endVoiceSession } from "@/lib/elevenlabs.functions";
import { getMyProfile, setAssistantLook } from "@/lib/profile.functions";
import { AssistantAvatar, type AvatarState } from "@/components/assistant-avatar";
import { LookBackdrop } from "@/components/look-backdrop";
import {
  ASSISTANT_LOOKS,
  DEFAULT_LOOK,
  lookReadback,
  matchLook,
  resolveLook,
  allLooks,
  registerCustomLooks,
  type CustomLook,
} from "@/lib/assistant-looks";
import { listCustomLooks } from "@/lib/looks.functions";
import { ManageLooksDialog } from "@/components/manage-looks-dialog";
import {
  DEFAULT_AGENT_CONTACT,
  builtinAgentContacts,
  mergeAgentContacts,
  readStoredAgentContact,
  resolveAgentContact,
  storeAgentContact,
  readDefaultAgentContact,
  storeDefaultAgentContact,
  type AgentContactRow,
} from "@/lib/agent-contacts";
import { getMyAgentIdentity, listAgentContacts } from "@/lib/agent-contacts.functions";
import { useVault } from "@/stores/vault";
import {
  Mic,
  X,
  PhoneOff,
  Loader2,
  Volume2,
  VolumeX,
  Send,
  Hand,
  Palette,
  Check,
  Settings2,
  CircleDot,
  CircleCheck,
  CircleX,
  Contact,
  Phone,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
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

type Activity = { id: string; label: string; status: "running" | "done" | "failed" };

function AiBubbleBody() {
  const [open, setOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [transcript, setTranscript] = useState<
    { role: "user" | "agent"; text: string; id: string }[]
  >([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [muted, setMuted] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [looksOpen, setLooksOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactId, setContactId] = useState<string>(DEFAULT_AGENT_CONTACT);
  const fetchAgentContacts = useServerFn(listAgentContacts);
  const fetchAgentIdentity = useServerFn(getMyAgentIdentity);
  const agentContactsQuery = useQuery({
    queryKey: ["agent-contacts"],
    queryFn: () => fetchAgentContacts({}),
    staleTime: 60_000,
  });
  // The assistant identity is resolved per user on the server — no persona is
  // shared between accounts.
  const agentIdentityQuery = useQuery({
    queryKey: ["agent-identity"],
    queryFn: () => fetchAgentIdentity({}),
    staleTime: 60_000,
  });
  const contactProfiles = useMemo(
    () =>
      mergeAgentContacts(
        agentContactsQuery.data as AgentContactRow[] | undefined,
        builtinAgentContacts(
          agentIdentityQuery.data?.identity,
          agentIdentityQuery.data?.owner,
        ),
      ),
    [agentContactsQuery.data, agentIdentityQuery.data],
  );
  const activeContact = resolveAgentContact(contactId, contactProfiles);
  const [defaultContactId, setDefaultContactId] =
    useState<string>(DEFAULT_AGENT_CONTACT);
  useEffect(() => {
    setContactId(readStoredAgentContact());
    setDefaultContactId(readDefaultAgentContact());
  }, []);
  const [look, setLook] = useState<string>(DEFAULT_LOOK);
  // Shown when the server says a vault PIN is required to grant the voice
  // session private-read access.
  const [pinPrompt, setPinPrompt] = useState(false);
  const [pin, setPin] = useState("");

  const navigate = useNavigate();
  const qc = useQueryClient();
  const vault = useVault();
  const getToken = useServerFn(getElevenLabsToken);
  const unlockVault = useServerFn(unlockVoiceVault);
  const endSession = useServerFn(endVoiceSession);
  const fetchProfile = useServerFn(getMyProfile);
  const saveLook = useServerFn(setAssistantLook);
  const fetchLooks = useServerFn(listCustomLooks);
  const wasConnected = useRef(false);
  const sessionToken = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const profile = useQuery({
    queryKey: ["profile", "assistant-look"],
    queryFn: () => fetchProfile({}),
    staleTime: 60_000,
  });

  const looksQuery = useQuery({
    queryKey: ["assistant-looks"],
    queryFn: () => fetchLooks({}),
    staleTime: 60_000,
  });

  const customLooks = useMemo<CustomLook[]>(
    () =>
      ((looksQuery.data as any[]) ?? [])
        .filter((r) => r.image_url)
        .map((r) => ({
          id: r.id as string,
          name: r.name as string,
          tagline: (r.tagline as string) ?? "Custom look",
          image: r.image_url as string,
          accent: (["primary", "accent", "secondary"].includes(r.accent)
            ? r.accent
            : "primary") as CustomLook["accent"],
          custom: true,
        })),
    [looksQuery.data],
  );

  // Make custom looks resolvable everywhere (avatar, voice matching).
  registerCustomLooks(customLooks);

  useEffect(() => {
    const saved = (profile.data as any)?.assistant_look;
    if (!saved) return;
    // Keep the saved id verbatim. Custom (uploaded) looks may not be
    // registered yet when the profile resolves first — resolving here would
    // silently downgrade the user's choice to the default look for the
    // session. Once looksQuery lands, the id resolves to their image.
    setLook(saved);
  }, [profile.data, customLooks]);

  const pushActivity = useCallback((label: string, status: Activity["status"] = "running") => {
    setActivity((a) => [{ id: crypto.randomUUID(), label, status }, ...a].slice(0, 10));
  }, []);

  const applyLook = useCallback(
    async (id: string) => {
      setLook(id);
      try {
        await saveLook({ data: { look: id } });
        qc.invalidateQueries({ queryKey: ["profile"] });
      } catch {
        toast.error("Couldn\u2019t save that look");
      }
      return lookReadback(resolveLook(id));
    },
    [saveLook, qc],
  );

  const conversation = useConversation({
    clientTools: {
      navigate: ({ to }: { to: string }) => {
        const dest = String(to || "/").trim();
        navigate({ to: dest as any }).catch(() => {});
        pushActivity(`navigated to ${dest}`, "done");
        return "navigated";
      },
      list_assistant_looks: () => {
        setLooksOpen(true);
        return JSON.stringify({
          current: look,
          looks: allLooks().map((l) => ({
            id: l.id,
            name: l.name,
            tagline: l.tagline,
            custom: !!l.custom,
          })),
        });
      },
      set_assistant_look: async ({ look: requested }: { look: string }) => {
        const match = matchLook(String(requested ?? ""));
        if (!match)
          return `Unknown look. Available: ${allLooks()
            .map((l) => l.name)
            .join(", ")}.`;
        const readback = await applyLook(match.id);
        pushActivity(`look \u2192 ${match.name}`, "done");
        toast.success(readback);
        return readback;
      },
      open_vault: () => {
        navigate({ to: "/vault" });
        vault.unlock();
        return "vault opened";
      },
      close_vault: () => {
        vault.lock();
        return "vault closed";
      },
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
          pushActivity("private access unlocked (15 min)", "done");
          return `private access unlocked for ${res.minutes} minutes`;
        } catch {
          return "denied: could not unlock";
        }
      },
      show_toast: ({ title, message }: { title: string; message?: string }) => {
        toast(title, { description: message });
        return "shown";
      },
      refresh_data: () => {
        qc.invalidateQueries();
        return "refreshed";
      },
    },
    onConnect: () => {
      wasConnected.current = true;
    },
    onDisconnect: () => {
      if (wasConnected.current) toast("Voice agent ended");
      wasConnected.current = false;
    },
    onMessage: (msg: any) => {
      if (msg?.type === "user_transcript") {
        const t = msg.user_transcription_event?.user_transcript;
        if (t) {
          setTranscript((m) => [...m, { role: "user", text: t, id: crypto.randomUUID() }]);
          setThinking(true);
        }
        // Signal user activity so the agent yields to barge-in cleanly.
        try {
          (conversation as any).sendUserActivity?.();
        } catch {}
      } else if (msg?.type === "agent_response") {
        const t = msg.agent_response_event?.agent_response;
        setThinking(false);
        if (t) setTranscript((m) => [...m, { role: "agent", text: t, id: crypto.randomUUID() }]);
      } else if (msg?.type === "client_tool_call") {
        pushActivity(String(msg.client_tool_call?.tool_name ?? "tool"), "running");
      } else if (msg?.type === "agent_tool_response") {
        const failed = msg?.tool_has_been_called === false || msg?.is_error === true;
        const name = String(msg.tool_name ?? "tool");
        const nextStatus: Activity["status"] = failed ? "failed" : "done";
        setActivity((a) => {
          const idx = a.findIndex((x) => x.label === name && x.status === "running");
          if (idx === -1)
            return [{ id: crypto.randomUUID(), label: name, status: nextStatus }, ...a].slice(
              0,
              10,
            );
          const next = [...a];
          next[idx] = { ...next[idx], status: nextStatus };
          return next;
        });
      }
    },
    onError: (err: any) => {
      toast.error("Voice agent error", { description: err?.message ?? String(err) });
    },
  });

  const status = conversation.status as "connected" | "disconnected" | string;
  const isSpeaking = conversation.isSpeaking;

  const start = useCallback(
    async (opts?: { text?: boolean }) => {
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
        const {
          token,
          userId,
          isAdmin,
          email,
          sessionToken: st,
          conversationId,
        } = await getToken({});
        sessionToken.current = st;
        await conversation.startSession({
          conversationToken: token,
          connectionType: "webrtc",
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
            // Active agent contact profile so the agent can reference the
            // right identity and contact details.
            agent_name: activeContact.name,
            agent_role: activeContact.role,
            agent_phone: activeContact.phone,
            agent_email: activeContact.email,
          },
        } as any);
      } catch (e: any) {
        toast.error("Couldn\u2019t start voice", { description: e?.message ?? String(e) });
      } finally {
        setConnecting(false);
      }
    },
    [conversation, getToken, activeContact],
  );

  const stop = useCallback(async () => {
    await conversation.endSession();
    const st = sessionToken.current;
    sessionToken.current = null;
    if (st) {
      try {
        await endSession({ data: { sessionToken: st } });
      } catch {}
    }
    setTranscript([]);
  }, [conversation, endSession]);

  // Never leave a live microphone behind when the panel unmounts or the tab
  // goes away.
  useEffect(() => {
    const teardown = () => {
      try {
        void conversation.endSession();
      } catch {}
      const st = sessionToken.current;
      sessionToken.current = null;
      if (st) {
        try {
          void endSession({ data: { sessionToken: st } });
        } catch {}
      }
    };
    window.addEventListener("pagehide", teardown);
    return () => {
      window.removeEventListener("pagehide", teardown);
      teardown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      void (conversation.setVolume({ volume: muted ? 0 : 1 } as any) as any);
    } catch {}
  }, [muted, conversation]);

  const send = useCallback(() => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setTranscript((m) => [...m, { role: "user", text, id: crypto.randomUUID() }]);
    setThinking(true);
    try {
      (conversation as any).sendUserMessage?.(text);
    } catch {}
  }, [draft, conversation]);

  /** Politely interrupt the agent mid-sentence (barge-in without the mic). */
  const bargeIn = useCallback(() => {
    try {
      (conversation as any).interrupt?.();
    } catch {}
    try {
      (conversation as any).sendUserActivity?.();
    } catch {}
    pushActivity("interrupted the assistant", "done");
  }, [conversation, pushActivity]);

  const avatarState: AvatarState = useMemo(() => {
    if (connecting) return "connecting";
    if (status !== "connected") return "idle";
    if (isSpeaking) return "speaking";
    if (thinking) return "thinking";
    return "listening";
  }, [connecting, status, isSpeaking, thinking]);

  const currentLook = resolveLook(look);

  // Keep the transcript pinned to the newest turn.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript, thinking, activity]);

  // Immersive mode: lock background scroll and close on Escape.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Closing the chat window always terminates the live voice session.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      void stop();
    }
  }, [open, stop]);

  return (
    <>
      {!open && (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-card shadow-lg ring-1 ring-border/60 transition hover:scale-105 active:scale-95",
          "bottom-20 md:bottom-6",
          status === "connected" && "ring-4 ring-primary/30",
        )}
        aria-label="Open voice assistant"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <AssistantAvatar look={look} state={avatarState} size={52} />
      </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Voice assistant"
          className={cn(
            "fixed inset-0 z-50 flex flex-col overflow-hidden bg-background paper",
            "animate-in fade-in duration-200",
          )}
          style={{
            paddingTop: "env(safe-area-inset-top)",
            paddingBottom: "env(safe-area-inset-bottom)",
          }}
        >
          <LookBackdrop look={look} state={avatarState} />

          <header className="relative z-10 mx-auto flex w-full max-w-3xl items-center gap-3 border-b border-border/40 px-4 py-3 sm:px-6 sm:py-4">
            <div className="min-w-0 flex-1">
              <div className="truncate font-serif text-lg sm:text-xl">
                {currentLook.name} · plan.It voice
              </div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                {status === "connected"
                  ? isSpeaking
                    ? "speaking…"
                    : thinking
                      ? "thinking…"
                      : "listening…"
                  : connecting
                    ? "connecting…"
                    : "ready"}
              </div>
            </div>
            <button
              onClick={() => setContactOpen((o) => !o)}
              className={cn(
                "grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground",
                contactOpen && "text-foreground",
              )}
              aria-label="Assistant contact card"
              title="Assistant contact card"
            >
              <Contact className="h-5 w-5" />
            </button>
            <button
              onClick={() => setLooksOpen((o) => !o)}
              className={cn(
                "grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground",
                looksOpen && "text-foreground",
              )}
              aria-label="Choose assistant look"
              title="Choose assistant look"
            >
              <Palette className="h-5 w-5" />
            </button>
            <button
              onClick={() => setOpen(false)}
              className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close assistant"
            >
              <X className="h-5 w-5" />
            </button>
          </header>

          {contactOpen && (
            <div className="relative z-10 mx-auto w-full max-w-3xl border-b border-border/40 bg-background/70 px-4 py-3 backdrop-blur sm:px-6">
              <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                Agent identity · default:{" "}
                {resolveAgentContact(defaultContactId, contactProfiles).name}
              </div>
              <div
                role="tablist"
                aria-label="Agent contact profiles"
                className="mb-3 flex gap-2 overflow-x-auto pb-1"
              >
                {contactProfiles.map((c) => {
                  const active = c.id === activeContact.id;
                  const isDefault = c.id === defaultContactId;
                  return (
                    <button
                      key={c.id}
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setContactId(c.id);
                        storeAgentContact(c.id);
                      }}
                      className={cn(
                        "flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 text-sm transition",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/50 bg-card/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      <span className="truncate">{c.name}</span>
                      {isDefault && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[9px] uppercase tracking-widest",
                            active
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          default
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  size="sm"
                  className="min-h-10"
                  disabled={defaultContactId === activeContact.id}
                  onClick={() => {
                    storeDefaultAgentContact(activeContact.id);
                    setDefaultContactId(activeContact.id);
                    setContactId(activeContact.id);
                    toast.success(`${activeContact.name} is now your default agent`, {
                      description: "New chat sessions start with this profile.",
                    });
                  }}
                >
                  <Star className="mr-1.5 h-4 w-4" />
                  {defaultContactId === activeContact.id
                    ? "Default agent"
                    : "Set as default"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="min-h-10"
                  onClick={() => {
                    setOpen(false);
                    navigate({ to: "/agent-profiles" });
                  }}
                >
                  Manage profiles
                </Button>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-border/50 bg-card p-3 shadow-sm sm:p-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Contact className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-serif text-lg text-foreground">
                    {activeContact.name}
                  </div>
                  <div className="text-xs text-muted-foreground">{activeContact.role}</div>
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <a
                  href={`tel:${activeContact.phone}`}
                  className="flex items-center gap-3 rounded-xl border border-border/50 bg-card/60 px-3 py-2.5 text-sm text-foreground transition hover:bg-muted"
                >
                  <Phone className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 truncate">{activeContact.phoneDisplay}</span>
                </a>
                <a
                  href={`mailto:${activeContact.email}`}
                  className="flex items-center gap-3 rounded-xl border border-border/50 bg-card/60 px-3 py-2.5 text-sm text-foreground transition hover:bg-muted"
                >
                  <Mail className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 truncate">{activeContact.email}</span>
                </a>
              </div>
            </div>
          )}

          {looksOpen && (
            <div className="relative z-10 mx-auto w-full max-w-3xl border-b border-border/40 bg-background/70 px-4 py-3 backdrop-blur sm:px-6">
              <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                Looks · session backdrop
              </div>
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {allLooks().map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => {
                        void applyLook(l.id);
                        pushActivity(`look → ${l.name}`, "done");
                      }}
                      className="group flex w-full flex-col gap-1 text-left"
                      aria-pressed={look === l.id}
                      title={l.tagline}
                    >
                      <span
                        className={cn(
                          "relative block aspect-[4/5] w-full overflow-hidden rounded-xl border bg-muted",
                          look === l.id ? "border-primary ring-2 ring-primary/40" : "border-border/50",
                        )}
                      >
                        <img
                          src={resolveLook(l.id).image}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        {look === l.id && (
                          <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </span>
                      <span className="truncate text-[11px] text-muted-foreground group-hover:text-foreground">
                        {l.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  Or say “switch your look to {ASSISTANT_LOOKS[2].name}.”
                </p>
                <button
                  type="button"
                  onClick={() => setManageOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <Settings2 className="h-3.5 w-3.5" /> Manage &amp; upload Looks
                </button>
              </div>
            </div>
          )}

          <ManageLooksDialog
            open={manageOpen}
            onOpenChange={setManageOpen}
            customLooks={customLooks}
            currentLook={look}
            onSelect={(id) => void applyLook(id)}
          />

          <div
            ref={scrollRef}
            className="relative z-10 mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-8"
          >
            {transcript.length === 0 ? (
              <div className="grid h-full place-items-center text-center text-base text-muted-foreground">
                <div>
                  <p className="font-serif text-2xl text-foreground sm:text-3xl">
                    Hi. Talk to plan.It.
                  </p>
                  <p className="mx-auto mt-2 max-w-sm text-sm">
                    Try: “What’s due this week?”, “Add milk to grocery,” “Open the vault,” “Switch
                    your look to Aurora.”
                  </p>
                </div>
              </div>
            ) : (
              <ul className="space-y-4 text-[15px] leading-relaxed sm:text-base">
                {transcript.map((m) => (
                  <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                    {m.role === "user" ? (
                      <span className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">
                        {m.text}
                      </span>
                    ) : (
                      <span className="whitespace-pre-wrap text-foreground">{m.text}</span>
                    )}
                  </li>
                ))}
                {thinking && <li className="animate-pulse text-muted-foreground">Thinking…</li>}
              </ul>
            )}

            {activity.length > 0 && (
              <details className="mt-4 text-xs text-muted-foreground">
                <summary className="cursor-pointer">Tool activity ({activity.length})</summary>
                <ul className="mt-1 space-y-1">
                  {activity.map((a) => (
                    <li key={a.id} className="flex items-center gap-1.5">
                      {a.status === "running" ? (
                        <CircleDot className="h-3 w-3 animate-pulse text-primary" />
                      ) : a.status === "failed" ? (
                        <CircleX className="h-3 w-3 text-destructive" />
                      ) : (
                        <CircleCheck className="h-3 w-3 text-primary" />
                      )}
                      <span className={cn(a.status === "failed" && "text-destructive")}>
                        {a.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          {pinPrompt && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sessionToken.current) return;
                const res = await unlockVault({
                  data: { sessionToken: sessionToken.current, pin },
                });
                setPin("");
                if (res.ok) {
                  setPinPrompt(false);
                  vault.unlock();
                  pushActivity("private access unlocked (15 min)", "done");
                  toast.success("Private access unlocked for this call");
                } else {
                  toast.error("Incorrect vault PIN");
                }
              }}
              className="mx-auto flex w-full max-w-3xl items-center gap-2 border-t border-border/60 bg-muted/40 px-4 py-2 sm:px-6"
              style={{ position: "relative", zIndex: 10 }}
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
              <button
                type="submit"
                className="rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
              >
                Unlock
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinPrompt(false);
                  setPin("");
                }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
            </form>
          )}

          <footer className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between gap-2 border-t border-border/40 bg-background/60 px-4 py-4 backdrop-blur sm:px-6">
            {status !== "connected" ? (
              <div className="flex flex-1 flex-col items-center gap-3">
                <button
                  onClick={() => start()}
                  disabled={connecting}
                  className="flex w-full max-w-sm items-center justify-center gap-2 rounded-full bg-primary py-3.5 text-base font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                >
                  {connecting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                  {connecting ? "Connecting\u2026" : "Start voice"}
                </button>
                <button
                  onClick={() => {
                    setTextMode(true);
                    void start({ text: true });
                  }}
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
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground"
                  aria-label={muted ? "Unmute assistant voice" : "Mute assistant voice"}
                  title={muted ? "Unmute assistant voice" : "Mute assistant voice"}
                >
                  {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                </button>
                <button
                  onClick={bargeIn}
                  disabled={!isSpeaking}
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border/60 text-muted-foreground transition hover:text-foreground disabled:opacity-40"
                  aria-label="Interrupt the assistant"
                  title="Interrupt (barge-in)"
                >
                  <Hand className="h-5 w-5" />
                </button>
                {!textMode && (
                  <button
                    onClick={() => setTextMode(true)}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground"
                    aria-label="Type to the assistant"
                    title="Type instead"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                )}
                {textMode && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      send();
                    }}
                    className="flex flex-1 items-center gap-1"
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Type a request\u2026"
                      aria-label="Message the assistant"
                      className="min-w-0 flex-1 rounded-full border border-border/60 bg-background px-4 py-3 text-base outline-none focus:border-primary"
                    />
                    <button
                      type="submit"
                      aria-label="Send"
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                    >
                      <Send className="h-5 w-5" />
                    </button>
                  </form>
                )}
                <button
                  onClick={stop}
                  className={cn(
                    "flex shrink-0 items-center justify-center gap-2 rounded-full bg-destructive py-3 text-base font-medium text-destructive-foreground transition hover:opacity-90",
                    textMode ? "h-12 w-12" : "flex-1",
                  )}
                  aria-label="End voice session"
                >
                  <PhoneOff className="h-5 w-5" /> {!textMode && "End"}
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
