import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { listAdminMessages, resolveMessage } from "@/lib/admin.functions";
import { format } from "date-fns";
import { Mail } from "lucide-react";
import { appMeta } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  head: () => appMeta("Messages"),
  component: MessagesPage,
});

function MessagesPage() {
  const list = useServerFn(listAdminMessages);
  const resolve = useServerFn(resolveMessage);
  const qc = useQueryClient();
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [search, setSearch] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-messages", onlyOpen],
    queryFn: () => list({ data: { onlyOpen } }),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((m) =>
      [m.name, m.email, m.subject, m.body].some((f) => (f ?? "").toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const toggle = async (id: string, resolved: boolean) => {
    try {
      await resolve({ data: { id, resolved } });
      qc.invalidateQueries({ queryKey: ["admin-messages"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search messages…"
          className="max-w-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={onlyOpen} onCheckedChange={setOnlyOpen} />
          Only open
        </label>
        <span className="ml-auto text-xs text-muted-foreground">{filtered.length} of {rows.length}</span>
      </div>
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Inbox zero.</div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((m) => (
            <li key={m.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="font-medium">{m.name} <span className="text-muted-foreground">&lt;{m.email}&gt;</span></div>
                  <div className="text-xs text-muted-foreground">{format(new Date(m.created_at), "MMM d, yyyy 'at' h:mm a")}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild size="sm" variant="outline">
                    <a
                      href={`mailto:${m.email}?subject=${encodeURIComponent(
                        `Re: ${m.subject ?? "your message"}`,
                      )}&body=${encodeURIComponent(
                        `Hi ${m.name},\n\n\n\n---\nOn ${format(new Date(m.created_at), "MMM d, yyyy")} you wrote:\n${m.body.split("\n").map((l) => `> ${l}`).join("\n")}`,
                      )}`}
                    >
                      <Mail className="mr-1 h-4 w-4" /> Reply
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    variant={m.resolved_at ? "ghost" : "secondary"}
                    onClick={() => toggle(m.id, !m.resolved_at)}
                  >
                    {m.resolved_at ? "Reopen" : "Mark resolved"}
                  </Button>
                </div>
              </div>
              {m.subject && <div className="mt-2 text-sm font-medium">{m.subject}</div>}
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground/90">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}