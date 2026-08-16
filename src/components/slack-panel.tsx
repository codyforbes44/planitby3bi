import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format, isToday } from "date-fns";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Send, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  listSlackIntakeLog,
  listSlackMessages,
  processSlackIntake,
  sendSlackMessage,
} from "@/lib/slack.functions";

const CHANNEL = "plan-it";

function whenTs(ts: string) {
  const d = new Date(Number(ts) * 1000);
  return isToday(d) ? format(d, "h:mm a") : format(d, "MMM d, h:mm a");
}

/**
 * Jessica's Slack channel: read #plan-it, run the shared command vocabulary on
 * demand and post as Jessica. Mobile-first single column.
 */
export function SlackTab() {
  const queryClient = useQueryClient();
  const fetchMessages = useServerFn(listSlackMessages);
  const fetchLog = useServerFn(listSlackIntakeLog);
  const runIntake = useServerFn(processSlackIntake);
  const post = useServerFn(sendSlackMessage);
  const [draft, setDraft] = useState("");
  const [showLog, setShowLog] = useState(false);

  const messages = useQuery({
    queryKey: ["slack", "messages", CHANNEL],
    queryFn: () => fetchMessages({ data: { channel: CHANNEL, limit: 25 } }),
    staleTime: 20_000,
  });

  const log = useQuery({
    queryKey: ["slack", "log"],
    queryFn: () => fetchLog({ data: { limit: 15 } }),
    enabled: showLog,
    staleTime: 15_000,
  });

  const process = useMutation({
    mutationFn: () => runIntake({ data: { channel: CHANNEL } }),
    onSuccess: (r: { processed: number }) => {
      toast.success(
        r.processed ? `Processed ${r.processed} message${r.processed === 1 ? "" : "s"}` : "No new commands",
      );
      setShowLog(true);
      queryClient.invalidateQueries({ queryKey: ["slack"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const send = useMutation({
    mutationFn: () => post({ data: { channel: CHANNEL, text: draft } }),
    onSuccess: () => {
      setDraft("");
      toast.success("Posted to #plan-it");
      queryClient.invalidateQueries({ queryKey: ["slack", "messages"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <div className="border-b border-border/60 bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-xs font-medium">#{CHANNEL}</span>
          <Button
            size="sm"
            variant="secondary"
            className="h-9 text-xs"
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
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh channel"
            className="h-9 w-9 shrink-0"
            onClick={() => messages.refetch()}
          >
            <RefreshCw className={`h-4 w-4 ${messages.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
          Jessica checks #{CHANNEL} every 5 minutes. Post commands like “add todo buy filters”,
          “add wf-task order brake pads Due: Friday” or “upd expense Lovable Amount: 42.00” and she
          replies in thread — huddles included.
        </p>
        {showLog && (
          <div className="mt-2 space-y-1.5">
            {log.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : log.data?.length ? (
              log.data.map((row) => (
                <div key={row.id} className="flex items-start gap-2 rounded-md bg-background/70 px-2 py-1.5">
                  {row.status === "done" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{row.text || row.command || "(no text)"}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.detail || row.status} · {row.sender}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-[11px] text-muted-foreground">No Slack activity yet.</p>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        {messages.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : messages.error ? (
          <p className="text-sm text-destructive">{(messages.error as Error).message}</p>
        ) : messages.data?.length ? (
          <ul className="space-y-3">
            {[...messages.data].reverse().map((m) => (
              <li
                key={m.ts}
                className={`rounded-lg px-3 py-2 ${m.isJessica ? "bg-primary/10" : "bg-muted/40"}`}
              >
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-xs font-semibold">{m.author}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{whenTs(m.ts)}</span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-6 text-center text-sm text-muted-foreground">No messages in #{CHANNEL} yet.</p>
        )}
      </div>

      <div className="space-y-2 border-t border-border/60 p-3">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message #${CHANNEL} as Jessica`}
          rows={2}
          className="text-sm"
        />
        <Button
          size="sm"
          className="w-full gap-2"
          disabled={!draft.trim() || send.isPending}
          onClick={() => send.mutate()}
        >
          {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Post to #{CHANNEL}
        </Button>
      </div>
    </>
  );
}
