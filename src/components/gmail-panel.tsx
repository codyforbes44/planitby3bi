import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format, isToday, parseISO } from "date-fns";
import {
  Mail, RefreshCw, Star, Archive, Trash2, MailOpen, ArrowLeft, Send, Loader2, Zap, CheckCircle2, AlertCircle, Hash,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsAdmin } from "@/hooks/use-is-admin";
import {
  getGmailMessage, listGmailMessages, modifyGmailMessage, sendGmailReply,
} from "@/lib/gmail.functions";
import { listEmailIntakeLog, processEmailIntake } from "@/lib/email-intake.functions";
import {
  getSlackStatus,
  getAgentBrainInfo,
  listSlackIntakeLog,
  sendSlackTest,
  sendSlackTestDm,
} from "@/lib/slack-intake.functions";

const LABELS = [
  { id: "INBOX", label: "Inbox" },
  { id: "STARRED", label: "Starred" },
  { id: "SENT", label: "Sent" },
] as const;

type Account = "primary" | "cron";

const ACCOUNTS = [
  { id: "primary", label: "Cody", email: "codyforbes@gmail.com" },
  { id: "cron", label: "Jessica", email: "planit.cron@gmail.com" },
] as const;

function when(iso: string | null) {
  if (!iso) return "";
  const d = parseISO(iso);
  return isToday(d) ? format(d, "h:mm a") : format(d, "MMM d");
}

export function GmailPanel() {
  const { data: isAdmin } = useIsAdmin();
  const [open, setOpen] = useState(false);
  if (!isAdmin) return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open inbox" className="h-10 w-10 text-muted-foreground">
          <Mail className="h-4 w-4" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        {open && <GmailBody />}
      </SheetContent>
    </Sheet>
  );
}

function GmailBody() {
  const queryClient = useQueryClient();
  const list = useServerFn(listGmailMessages);
  const get = useServerFn(getGmailMessage);
  const modify = useServerFn(modifyGmailMessage);
  const send = useServerFn(sendGmailReply);

  const [labelId, setLabelId] = useState<string>("INBOX");
  const [account, setAccount] = useState<Account>("primary");
  const [view, setView] = useState<"mail" | "slack">("mail");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const messages = useQuery({
    queryKey: ["gmail", "list", account, labelId, query],
    queryFn: () => list({ data: { account, labelId, ...(query ? { q: query } : {}) } }),
    staleTime: 30_000,
  });

  const message = useQuery({
    queryKey: ["gmail", "message", account, openId],
    queryFn: () => get({ data: { id: openId!, account } }),
    enabled: !!openId,
  });

  const act = useMutation({
    mutationFn: (vars: { id: string; action: "read" | "unread" | "star" | "unstar" | "archive" | "trash" }) =>
      modify({ data: { ...vars, account } }),
    onSuccess: (_r, vars) => {
      queryClient.invalidateQueries({ queryKey: ["gmail"] });
      if (vars.action === "archive" || vars.action === "trash") setOpenId(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sendReply = useMutation({
    mutationFn: async () => {
      const m = message.data;
      if (!m) throw new Error("No message selected");
      return send({
        data: {
          account,
          to: m.fromEmail,
          subject: m.subject.startsWith("Re:") ? m.subject : `Re: ${m.subject}`,
          body: reply,
          threadId: m.threadId,
          replyToMessageId: m.id,
        },
      });
    },
    onSuccess: () => {
      setReply("");
      toast.success("Reply sent");
      queryClient.invalidateQueries({ queryKey: ["gmail"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (openId) {
    const m = message.data;
    return (
      <>
        <SheetHeader className="border-b border-border/60 px-4 py-3 text-left">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" aria-label="Back to inbox" className="h-9 w-9" onClick={() => setOpenId(null)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <SheetTitle className="min-w-0 flex-1 truncate font-serif text-base">
              {m?.subject ?? "Loading…"}
            </SheetTitle>
          </div>
          <SheetDescription className="truncate text-xs">
            {m ? `${m.from || m.fromEmail} · ${when(m.date)}` : "Fetching message"}
          </SheetDescription>
        </SheetHeader>

        <div className="flex items-center gap-1 border-b border-border/60 px-3 py-2">
          <IconAction label="Mark unread" onClick={() => act.mutate({ id: openId, action: "unread" })}>
            <MailOpen className="h-4 w-4" />
          </IconAction>
          <IconAction
            label={m?.starred ? "Unstar" : "Star"}
            onClick={() => act.mutate({ id: openId, action: m?.starred ? "unstar" : "star" })}
          >
            <Star className={`h-4 w-4 ${m?.starred ? "fill-current text-primary" : ""}`} />
          </IconAction>
          <IconAction label="Archive" onClick={() => act.mutate({ id: openId, action: "archive" })}>
            <Archive className="h-4 w-4" />
          </IconAction>
          <IconAction label="Move to trash" onClick={() => act.mutate({ id: openId, action: "trash" })}>
            <Trash2 className="h-4 w-4" />
          </IconAction>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {message.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : message.error ? (
            <p className="text-sm text-destructive">{(message.error as Error).message}</p>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{m?.body}</pre>
          )}
        </div>

        <div className="space-y-2 border-t border-border/60 p-3">
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={`Reply to ${m?.fromEmail ?? ""}`}
            rows={3}
            className="text-sm"
          />
          <Button
            size="sm"
            className="w-full gap-2"
            disabled={!reply.trim() || sendReply.isPending}
            onClick={() => sendReply.mutate()}
          >
            {sendReply.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send reply
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <SheetHeader className="border-b border-border/60 px-4 py-3 text-left">
        <SheetTitle className="font-serif text-base">{view === "slack" ? "Slack" : "Inbox"}</SheetTitle>
        <SheetDescription className="text-xs">
          {view === "slack" ? "#plan-it and direct messages" : ACCOUNTS.find((a) => a.id === account)?.email}
        </SheetDescription>
      </SheetHeader>

      <div className="border-b border-border/60 px-3 pt-2">
        <Tabs value={view} onValueChange={(v) => setView(v as "mail" | "slack")}>
          <TabsList className="w-full">
            <TabsTrigger value="mail" className="flex-1 gap-1.5 text-xs">
              <Mail className="h-3.5 w-3.5" /> Mail
            </TabsTrigger>
            <TabsTrigger value="slack" className="flex-1 gap-1.5 text-xs">
              <Hash className="h-3.5 w-3.5" /> Slack
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {view === "slack" ? (
        <SlackPanel />
      ) : (
      <>
      <div className="space-y-2 border-b border-border/60 px-3 py-2">
        <Tabs
          value={account}
          onValueChange={(v) => {
            setAccount(v as Account);
            setOpenId(null);
          }}
        >
          <TabsList className="w-full">
            {ACCOUNTS.map((a) => (
              <TabsTrigger key={a.id} value={a.id} className="flex-1 text-xs">
                {a.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Tabs value={labelId} onValueChange={setLabelId}>
          <TabsList className="w-full">
            {LABELS.map((l) => (
              <TabsTrigger key={l.id} value={l.id} className="flex-1 text-xs">
                {l.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
          }}
        >
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mail"
            className="h-10 text-sm"
            aria-label="Search mail"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Refresh inbox"
            className="h-10 w-10 shrink-0"
            onClick={() => messages.refetch()}
          >
            <RefreshCw className={`h-4 w-4 ${messages.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </form>
      </div>

      {account === "cron" && <IntakeBar />}

      <div className="flex-1 overflow-y-auto">
        {messages.isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : messages.error ? (
          <p className="p-4 text-sm text-destructive">{(messages.error as Error).message}</p>
        ) : (messages.data?.messages.length ?? 0) === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">No messages here.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {messages.data!.messages.map((m) => (
              <li key={m.id} className="flex items-stretch">
                <button
                  type="button"
                  className="min-w-0 flex-1 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    setOpenId(m.id);
                    setReply("");
                    if (m.unread) act.mutate({ id: m.id, action: "read" });
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate text-sm ${m.unread ? "font-semibold" : ""}`}>
                      {m.from || m.fromEmail}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{when(m.date)}</span>
                  </div>
                  <div className={`truncate text-sm ${m.unread ? "font-medium" : "text-muted-foreground"}`}>
                    {m.subject}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{m.snippet}</div>
                </button>
                <IconAction
                  label={m.starred ? `Unstar ${m.subject}` : `Star ${m.subject}`}
                  onClick={() => act.mutate({ id: m.id, action: m.starred ? "unstar" : "star" })}
                >
                  <Star className={`h-4 w-4 ${m.starred ? "fill-current text-primary" : ""}`} />
                </IconAction>
              </li>
            ))}
          </ul>
        )}
      </div>
      </>
      )}
    </>
  );
}

/**
 * Command-intake controls for Jessica's inbox: run a pass on demand and see the
 * most recent subject-line commands she executed.
 */
function IntakeBar() {
  const queryClient = useQueryClient();
  const runIntake = useServerFn(processEmailIntake);
  const fetchLog = useServerFn(listEmailIntakeLog);
  const [showLog, setShowLog] = useState(false);

  const log = useQuery({
    queryKey: ["email-intake", "log"],
    queryFn: () => fetchLog({ data: { limit: 15 } }),
    enabled: showLog,
    staleTime: 15_000,
  });

  const process = useMutation({
    mutationFn: () => runIntake({}),
    onSuccess: (r: { processed: number }) => {
      toast.success(
        r.processed
          ? `Processed ${r.processed} message${r.processed === 1 ? "" : "s"}`
          : "No new commands",
      );
      setShowLog(true);
      queryClient.invalidateQueries({ queryKey: ["email-intake"] });
      queryClient.invalidateQueries({ queryKey: ["gmail"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="border-b border-border/60 bg-muted/30 px-3 py-2">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="h-9 flex-1 text-xs"
          disabled={process.isPending}
          onClick={() => process.mutate()}
        >
          {process.isPending ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Zap className="mr-1.5 h-3.5 w-3.5" />
          )}
          Process now
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-9 shrink-0 text-xs text-muted-foreground"
          onClick={() => setShowLog((v) => !v)}
        >
          {showLog ? "Hide activity" : "Activity"}
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
        Runs automatically every 15 minutes. Subject lines like “add todo”, “add expense-re”,
        “add document-bill” or “upd wf-task” are executed and replied to.
      </p>
      {showLog && (
        <div className="mt-2 space-y-1.5">
          {log.isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : log.data?.length ? (
            log.data.map((row) => (
              <div
                key={row.id}
                className="flex items-start gap-2 rounded-md bg-background/70 px-2 py-1.5"
              >
                {row.status === "done" ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{row.subject || "(no subject)"}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {row.detail || row.command || row.status} · {when(row.created_at)}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-[11px] text-muted-foreground">No intake activity yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

function IconAction({
  label, onClick, children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      className="my-1 h-10 w-10 shrink-0 text-muted-foreground hover:text-foreground"
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
/**
 * Slack tab: wiring status for Jessica's Slack app, a test post into #plan-it
 * and the most recent commands she handled from Slack.
 */
function SlackPanel() {
  const status = useServerFn(getSlackStatus);
  const brainInfo = useServerFn(getAgentBrainInfo);
  const fetchLog = useServerFn(listSlackIntakeLog);
  const test = useServerFn(sendSlackTest);
  const testDm = useServerFn(sendSlackTestDm);
  const queryClient = useQueryClient();

  const info = useQuery({ queryKey: ["slack", "status"], queryFn: () => status({}), staleTime: 60_000 });
  const log = useQuery({
    queryKey: ["slack", "log"],
    queryFn: () => fetchLog({ data: { limit: 15 } }),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const brain = useQuery({
    queryKey: ["slack", "brain"],
    queryFn: () => brainInfo({}),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const ping = useMutation({
    mutationFn: () => test({ data: { text: "plan.It is connected. Send me a command like “add todo: call the bank”." } }),
    onSuccess: () => {
      toast.success("Posted to #plan-it");
      queryClient.invalidateQueries({ queryKey: ["slack"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const dm = useMutation({
    mutationFn: () => testDm({}),
    onSuccess: () => toast.success("Jessica sent you a DM"),
    onError: (e: Error) => toast.error(e.message),
  });

  const s = info.data as
    | {
        configured: boolean;
        bot?: string | null;
        channel?: string | null;
        error?: string;
        scopes?: string[];
        channels?: { id: string; name: string; is_member: boolean }[];
        lastEventAt?: string | null;
        links?: { slack_user_id: string | null; slack_email: string | null; note?: string | null }[];
        requestUrl?: string;
      }
    | undefined;
  const memberChannels = (s?.channels ?? []).filter((c) => c.is_member);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="border-b border-border/60 bg-primary/5 px-3 py-2.5">
        {brain.isLoading ? (
          <Skeleton className="h-8 w-full" />
        ) : brain.data ? (
          <>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              <span className="text-xs font-medium">Live knowledge base</span>
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                {brain.data.model}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              {brain.data.catalog} · {brain.data.slackTools} of {brain.data.totalTools} tools
              available here ({brain.data.blockedTools} blocked for privacy) ·{" "}
              {(brain.data.promptChars / 1000).toFixed(1)}k-char shared prompt
              {brain.data.lastAnswerAt ? ` · last answer ${when(brain.data.lastAnswerAt)}` : ""}
            </p>
          </>
        ) : null}
      </div>
      <div className="border-b border-border/60 bg-muted/30 px-3 py-3">
        {info.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : !s?.configured ? (
          <p className="text-xs leading-snug text-muted-foreground">
            Slack isn’t connected yet. Create Jessica’s Slack app from the manifest in{" "}
            <span className="font-medium">docs/slack-setup.md</span>, then add her bot token and
            signing secret.
          </p>
        ) : s.error ? (
          <p className="text-xs leading-snug text-destructive">{s.error}</p>
        ) : (
          <>
            <p className="text-xs">
              Connected as <span className="font-medium">{s.bot}</span>
              {s.channel ? " · #plan-it linked" : " · #plan-it not found (invite her to the channel)"}
            </p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-2 h-9 w-full text-xs"
              disabled={ping.isPending || !s.channel}
              onClick={() => ping.mutate()}
            >
              {ping.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              Post test message
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="mt-1.5 h-9 w-full text-xs"
              disabled={dm.isPending}
              onClick={() => dm.mutate()}
            >
              {dm.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              Send me a test DM
            </Button>
            <dl className="mt-2 space-y-1 text-[11px] leading-snug text-muted-foreground">
              <div>
                <span className="font-medium text-foreground">Channels: </span>
                {memberChannels.length
                  ? memberChannels.map((c) => `#${c.name}`).join(", ")
                  : "none — run /invite @Jessica in #plan-it"}
              </div>
              <div>
                <span className="font-medium text-foreground">Events received: </span>
                {s.lastEventAt
                  ? `last ${when(s.lastEventAt)}`
                  : "never — set the Event Subscriptions request URL in Slack"}
              </div>
              <div className="break-all">
                <span className="font-medium text-foreground">Request URL: </span>
                {s.requestUrl}
              </div>
              <div>
                <span className="font-medium text-foreground">Linked Slack users: </span>
                {s.links?.length
                  ? s.links
                      .map((l) => l.slack_email || l.slack_user_id || "?")
                      .join(", ")
                  : "none — Slack senders must be linked to a plan.It account"}
              </div>
              <div>
                <span className="font-medium text-foreground">Scopes: </span>
                {s.scopes?.length ? s.scopes.join(", ") : "unknown"}
              </div>
            </dl>
          </>
        )}
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          In #plan-it or a DM, messages like “add todo: call the bank”, “add expense-re”, “add
          document-bill” (with a file) or “upd wf-task” run instantly and Jessica replies in thread.
        </p>
      </div>

      <div className="space-y-1.5 p-3">
        {log.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : log.data?.length ? (
          log.data.map((row) => (
            <div key={row.id} className="flex items-start gap-2 rounded-md bg-muted/40 px-2 py-1.5">
              {row.status === "done" ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{row.text || row.command || "(no text)"}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {row.detail || row.status} · {when(row.created_at)}
                </p>
              </div>
            </div>
          ))
        ) : (
          <p className="text-[11px] text-muted-foreground">No Slack activity yet.</p>
        )}
      </div>
    </div>
  );
}
