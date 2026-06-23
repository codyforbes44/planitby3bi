import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { formatDistanceToNow, parseISO } from "date-fns";
import { Trash2, RotateCcw, Star, ListChecks, Coins, Lock } from "lucide-react";
import { listTrash, restoreItem, purgeItem, emptyTrash, type TrashKind } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { ListSkeleton } from "@/components/list-skeleton";
import { useConfirm } from "@/components/confirm-dialog";

export const Route = createFileRoute("/_authenticated/trash")({
  head: () => ({ meta: [{ title: "Trash — plan.It" }] }),
  component: TrashView,
});

const KIND_LABEL: Record<TrashKind, string> = {
  priorities: "Priority",
  tasks: "Task",
  pawn_items: "One Off",
  vault_notes: "Vault note",
};

const KIND_ICON: Record<TrashKind, typeof Star> = {
  priorities: Star,
  tasks: ListChecks,
  pawn_items: Coins,
  vault_notes: Lock,
};

function TrashView() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useServerFn(listTrash);
  const restore = useServerFn(restoreItem);
  const purge = useServerFn(purgeItem);
  const empty = useServerFn(emptyTrash);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["trash"],
    queryFn: () => list({}),
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["trash"] });
    qc.invalidateQueries({ queryKey: ["priorities"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["pawn"] });
    qc.invalidateQueries({ queryKey: ["vault-notes"] });
    qc.invalidateQueries({ queryKey: ["vault-items"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const restoreMut = useMutation({
    mutationFn: (v: { kind: TrashKind; id: string }) => restore({ data: v }),
    onSuccess: () => {
      toast.success("Restored");
      invalidateAll();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Restore failed"),
  });

  const purgeMut = useMutation({
    mutationFn: (v: { kind: TrashKind; id: string }) => purge({ data: v }),
    onSuccess: () => {
      toast.success("Deleted forever");
      invalidateAll();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Delete failed"),
  });

  const emptyMut = useMutation({
    mutationFn: () => empty({}),
    onSuccess: (r) => {
      toast.success(`Trash emptied · ${r.count} removed`);
      invalidateAll();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Empty trash failed"),
  });

  const onPurge = async (kind: TrashKind, id: string, label: string) => {
    const ok = await confirm({
      title: "Delete forever?",
      description: `"${label}" will be permanently removed. This cannot be undone.`,
      confirmLabel: "Delete forever",
      destructive: true,
    });
    if (ok) purgeMut.mutate({ kind, id });
  };

  const onEmpty = async () => {
    const ok = await confirm({
      title: "Empty trash?",
      description: `All ${rows.length} item${rows.length === 1 ? "" : "s"} in trash will be permanently removed.`,
      confirmLabel: "Empty trash",
      destructive: true,
    });
    if (ok) emptyMut.mutate();
  };

  return (
    <PageShell
      title="Trash"
      subtitle="Restore items or delete them forever."
      action={
        rows.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={onEmpty} className="text-destructive">
            <Trash2 className="mr-2 h-4 w-4" />
            Empty trash
          </Button>
        ) : null
      }
    >
      {isLoading ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-5 w-5" />}
          title="Trash is empty"
          description="Deleted priorities, tasks, one-offs, and vault notes appear here."
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {rows.map((r) => {
            const Icon = KIND_ICON[r.kind];
            return (
              <li key={`${r.kind}-${r.id}`} className="flex items-center gap-3 px-4 py-3">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{r.label}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline" className="text-[10px]">
                      {KIND_LABEL[r.kind]}
                    </Badge>
                    <span>
                      deleted {formatDistanceToNow(parseISO(r.deleted_at), { addSuffix: true })}
                    </span>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => restoreMut.mutate({ kind: r.kind, id: r.id })}
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  Restore
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => onPurge(r.kind, r.id, r.label)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </PageShell>
  );
}