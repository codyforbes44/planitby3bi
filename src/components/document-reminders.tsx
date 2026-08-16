/**
 * Reminders extracted from a document's digest.
 *
 * Each row is a suggestion the user confirms (which creates a calendar
 * appointment and syncs it to Google Calendar when connected), edits, or
 * dismisses. Notice windows carry a lead time so the reminder lands ahead of the
 * actual deadline.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  confirmActionable, dismissActionable, extractDocumentActionables,
  listActionables, updateActionable,
} from "@/lib/documents.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CalendarPlus, Check, Loader2, Undo2, Wand2, X } from "lucide-react";
import { toast } from "sonner";

const KIND_LABEL: Record<string, string> = {
  due_date: "Due date",
  notice_date: "Notice window",
  required_document: "Document needed",
  appointment: "Appointment",
  action: "Action",
};

function tz(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

export function DocumentReminders({ documentId }: { documentId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listActionables);
  const confirm = useServerFn(confirmActionable);
  const dismiss = useServerFn(dismissActionable);
  const patch = useServerFn(updateActionable);
  const extract = useServerFn(extractDocumentActionables);

  const key = ["document-actionables", documentId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { document_id: documentId, status: "all" } }),
  });
  const [dates, setDates] = useState<Record<string, string>>({});
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["appointments"] });
  };

  const confirmM = useMutation({
    mutationFn: (v: { id: string; due_date?: string }) => confirm({ data: v }),
    onSuccess: (r) => {
      toast.success(
        r.google_synced ? "Added to your calendar and synced to Google" : "Added to your calendar",
      );
      invalidate();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add reminder"),
  });

  const dismissM = useMutation({
    mutationFn: (v: { id: string; dismissed: boolean }) => dismiss({ data: v }),
    onSuccess: invalidate,
  });

  const saveDate = useMutation({
    mutationFn: (v: { id: string; due_date: string }) => patch({ data: v }),
    onSuccess: invalidate,
  });

  const rescan = useMutation({
    mutationFn: () => extract({ data: { document_id: documentId, timezone: tz() } }),
    onSuccess: (r) => {
      toast[r.ok ? "success" : "message"](
        r.ok ? `Found ${(r as any).count ?? 0} actionable item(s)` : (r as any).error,
      );
      invalidate();
    },
    onError: () => toast.error("Could not scan for reminders"),
  });

  const rows = q.data ?? [];
  const pending = rows.filter((r) => r.status === "pending");
  const done = rows.filter((r) => r.status !== "pending");

  return (
    <div className="mt-2 rounded-md border border-border/50 bg-muted/20 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-primary">
          <CalendarPlus className="h-3 w-3" /> Reminders
          {pending.length > 0 && (
            <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px]">
              {pending.length} to confirm
            </Badge>
          )}
        </div>
        <Button
          variant="ghost" size="sm" className="h-7 px-2 text-xs"
          disabled={rescan.isPending}
          onClick={() => rescan.mutate()}
        >
          {rescan.isPending ? (
            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
          ) : (
            <Wand2 className="mr-1 h-3 w-3" />
          )}
          Scan
        </Button>
      </div>

      {q.isLoading ? (
        <p className="mt-1.5 text-xs text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-1.5 text-xs italic text-muted-foreground">
          Nothing actionable found yet — run a scan after the summary is ready.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {[...pending, ...done].map((r) => {
            const dateValue = dates[r.id] ?? r.due_date ?? "";
            const isDismissed = r.status === "dismissed";
            return (
              <li
                key={r.id}
                className={`rounded-md border border-border/50 bg-card/60 p-2 ${isDismissed ? "opacity-50" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="text-[10px]">
                    {KIND_LABEL[r.kind] ?? r.kind}
                  </Badge>
                  <span className="text-sm font-medium">{r.title}</span>
                  {r.status === "confirmed" && (
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-primary">
                      <Check className="h-3 w-3" /> On calendar
                    </span>
                  )}
                </div>
                {r.detail && (
                  <p className="mt-1 text-xs text-muted-foreground">{r.detail}</p>
                )}
                {r.lead_days > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reminds {r.lead_days} day{r.lead_days === 1 ? "" : "s"} before the date.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    aria-label={`Date for ${r.title}`}
                    className="h-8 w-[9.5rem] text-xs"
                    value={dateValue}
                    disabled={r.status === "confirmed"}
                    onChange={(e) => setDates((d) => ({ ...d, [r.id]: e.target.value }))}
                    onBlur={(e) =>
                      e.target.value &&
                      e.target.value !== r.due_date &&
                      saveDate.mutate({ id: r.id, due_date: e.target.value })
                    }
                  />
                  {r.status !== "confirmed" && (
                    <>
                      <Button
                        size="sm" className="h-8 text-xs"
                        disabled={confirmM.isPending || !dateValue}
                        onClick={() =>
                          confirmM.mutate({ id: r.id, due_date: dateValue || undefined })
                        }
                      >
                        {confirmM.isPending && confirmM.variables?.id === r.id ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <CalendarPlus className="mr-1 h-3 w-3" />
                        )}
                        Confirm &amp; add
                      </Button>
                      <Button
                        variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground"
                        onClick={() => dismissM.mutate({ id: r.id, dismissed: !isDismissed })}
                      >
                        {isDismissed ? (
                          <><Undo2 className="mr-1 h-3 w-3" /> Restore</>
                        ) : (
                          <><X className="mr-1 h-3 w-3" /> Dismiss</>
                        )}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
