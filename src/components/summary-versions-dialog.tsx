/**
 * Summary version history for one document.
 *
 * Re-summarizing keeps every prior digest, so this dialog lists them newest
 * first, lets two versions be shown side by side for comparison, and can restore
 * an older digest as the active one.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listSummaryVersions, restoreSummaryVersion } from "@/lib/documents.functions";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { History, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

function fmt(ts: string) {
  return new Date(ts).toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

/** Line-level diff marker: which lines differ between the two digests. */
function diffLines(a: string, b: string) {
  const bSet = new Set(b.split("\n").map((l) => l.trim()));
  return a.split("\n").map((line) => ({ line, changed: !bSet.has(line.trim()) }));
}

export function SummaryVersionsDialog({
  documentId, title, currentVersion,
}: {
  documentId: string;
  title: string;
  currentVersion: number;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [compare, setCompare] = useState<number[]>([]);
  const list = useServerFn(listSummaryVersions);
  const restore = useServerFn(restoreSummaryVersion);

  const q = useQuery({
    queryKey: ["summary-versions", documentId],
    queryFn: () => list({ data: { document_id: documentId } }),
    enabled: open,
  });

  const restoreM = useMutation({
    mutationFn: (version: number) => restore({ data: { document_id: documentId, version } }),
    onSuccess: () => {
      toast.success("Older summary restored as the active one");
      qc.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: () => toast.error("Could not restore that version"),
  });

  const versions = q.data ?? [];
  const toggle = (v: number) =>
    setCompare((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v].slice(-2)));

  const [aV, bV] = [...compare].sort((x, y) => y - x);
  const a = versions.find((v) => v.version === aV);
  const b = versions.find((v) => v.version === bV);
  const showDiff = !!a && !!b;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Summary history">
          <History className="h-4 w-4 text-muted-foreground" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif">Summary history</DialogTitle>
          <DialogDescription>
            {title} · {versions.length || currentVersion} version
            {(versions.length || currentVersion) === 1 ? "" : "s"}. Select two to compare.
          </DialogDescription>
        </DialogHeader>

        {q.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : versions.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">
            No archived versions yet — refresh the summary to create one.
          </p>
        ) : showDiff ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {[a!, b!].map((v, i) => (
                <div key={v.version} className="rounded-md border border-border/60 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <Badge variant={i === 0 ? "default" : "secondary"}>v{v.version}</Badge>
                    <span className="text-xs text-muted-foreground">{fmt(v.created_at)}</span>
                  </div>
                  <div className="space-y-0.5 text-sm">
                    {diffLines(v.summary, (i === 0 ? b! : a!).summary).map((l, idx) => (
                      <p
                        key={idx}
                        className={
                          l.changed
                            ? "rounded bg-primary/10 px-1 text-foreground"
                            : "px-1 text-muted-foreground"
                        }
                      >
                        {l.line || "\u00a0"}
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Highlighted lines differ between these two versions.
            </p>
            <Button variant="outline" size="sm" onClick={() => setCompare([])}>
              Back to list
            </Button>
          </div>
        ) : (
          <ul className="space-y-2">
            {versions.map((v) => (
              <li key={v.id} className="rounded-md border border-border/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={v.version === currentVersion ? "default" : "outline"}>
                    v{v.version}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{fmt(v.created_at)}</span>
                  {v.summary_model && (
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      {v.summary_model}
                    </span>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    <Button
                      variant={compare.includes(v.version) ? "secondary" : "ghost"}
                      size="sm" className="h-7 text-xs"
                      onClick={() => toggle(v.version)}
                    >
                      {compare.includes(v.version) ? "Selected" : "Compare"}
                    </Button>
                    <Button
                      variant="ghost" size="sm" className="h-7 text-xs"
                      disabled={restoreM.isPending}
                      onClick={() => restoreM.mutate(v.version)}
                    >
                      {restoreM.isPending && restoreM.variables === v.version ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="mr-1 h-3 w-3" />
                      )}
                      Restore
                    </Button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{v.summary}</p>
              </li>
            ))}
          </ul>
        )}
        {compare.length === 1 && (
          <p className="text-xs text-muted-foreground">Select one more version to compare.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
