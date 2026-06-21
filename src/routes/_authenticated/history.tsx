import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listHistory } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { ListSkeleton } from "@/components/list-skeleton";
import { EmptyState } from "@/components/empty-state";
import { RangePicker, type RangeValue } from "@/components/range-picker";
import {
  resolveRange, toIso, type RangePreset,
} from "@/lib/date-range";
import { format, parseISO } from "date-fns";
import { Archive, ArrowUpRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  KIND_DOT, KIND_LABEL, type EventKind,
} from "@/components/calendar/event-types";
import { Button } from "@/components/ui/button";

const PRESET = z.enum(["all", "today", "week", "month", "30d", "custom"]);
const KIND_KEY = z.enum(["prio", "exp", "pawn", "task"]);

const Search = z.object({
  preset: fallback(PRESET, "month").default("month"),
  from: z.string().optional(),
  to: z.string().optional(),
  kinds: fallback(z.array(KIND_KEY), ["prio", "exp", "pawn", "task"]).default(["prio", "exp", "pawn", "task"]),
});

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({ meta: [{ title: "History — Atelier" }] }),
  validateSearch: zodValidator(Search),
  component: HistoryPage,
});

type Row = {
  id: string;
  kind: EventKind;
  title: string;
  when: string;
  badge?: string;
  amount?: number;
  href: string;
};

function HistoryPage() {
  const search = Route.useSearch() as z.infer<typeof Search>;
  const navigate = useNavigate({ from: Route.fullPath });
  const list = useServerFn(listHistory);

  const range = useMemo(
    () => resolveRange(search.preset as RangePreset, { from: search.from, to: search.to }) ??
      { from: toIso(new Date(2000, 0, 1)), to: toIso(new Date()) },
    [search.preset, search.from, search.to],
  );
  const kinds = search.kinds as Array<z.infer<typeof KIND_KEY>>;
  const serverKinds: Array<"priorities" | "expenses" | "pawn" | "tasks"> = kinds.map(
    (k) => k === "prio" ? "priorities" : k === "exp" ? "expenses" : k === "task" ? "tasks" : "pawn",
  );

  const { data, isLoading } = useQuery({
    queryKey: ["history", range.from, range.to, [...serverKinds].sort().join(",")],
    queryFn: () => list({ data: { from: range.from, to: range.to, kinds: serverKinds as any } }),
    placeholderData: (prev: any) => prev,
  });

  const rows: Row[] = useMemo(() => {
    if (!data) return [];
    const out: Row[] = [];
    for (const p of data.priorities) out.push({
      id: `prio-${p.id}`, kind: "priority", title: p.title, when: p.updated_at,
      href: "/priorities", badge: "completed",
    });
    for (const e of data.expenses) out.push({
      id: `exp-${e.id}`, kind: "expense", title: e.name, when: e.updated_at,
      amount: Number(e.amount), href: "/expenses", badge: e.category ?? "paid",
    });
    for (const p of data.pawn) out.push({
      id: `pawn-${p.id}`, kind: "pawn", title: p.item, when: p.updated_at,
      amount: Number(p.amount), href: "/pawn", badge: p.status,
    });
    for (const t of data.tasks) out.push({
      id: `task-${t.id}`, kind: "task", title: t.title, when: t.updated_at,
      href: t.area === "house" ? "/house" : t.area === "business" ? "/business" : "/todo",
      badge: t.project ?? t.area,
    });
    return out.sort((a, b) => b.when.localeCompare(a.when));
  }, [data]);

  // Group by day for readability.
  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) {
      const day = r.when.slice(0, 10);
      const arr = m.get(day);
      if (arr) arr.push(r); else m.set(day, [r]);
    }
    return m;
  }, [rows]);

  function setSearch(patch: Partial<z.infer<typeof Search>>) {
    navigate({ search: (prev: any) => ({ ...prev, ...patch }) });
  }

  const rangeValue: RangeValue = {
    preset: search.preset as RangePreset,
    from: search.from,
    to: search.to,
  };

  return (
    <PageShell title="History" subtitle="What's been completed, paid, redeemed.">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <RangePicker
          value={rangeValue}
          onChange={(v) => setSearch({ preset: v.preset, from: v.from, to: v.to })}
        />
        <div className="flex flex-wrap items-center gap-1">
          {(["prio", "exp", "pawn", "task"] as const).map((k) => {
            const ek: EventKind = k === "prio" ? "priority" : k === "exp" ? "expense" : k === "task" ? "task" : "pawn";
            const active = kinds.includes(k);
            return (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const next = active ? kinds.filter((x) => x !== k) : [...kinds, k];
                  setSearch({ kinds: (next.length === 0 ? ["prio", "exp", "pawn", "task"] : next) as any });
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition",
                  active ? "border-border bg-background text-foreground"
                    : "border-transparent bg-muted/40 text-muted-foreground hover:bg-muted",
                )}
                aria-pressed={active}
              >
                <span className={cn("h-2 w-2 rounded-full", KIND_DOT[ek])} />
                {KIND_LABEL[ek]}
              </button>
            );
          })}
        </div>
        <span className="ml-auto text-xs text-muted-foreground">
          {rows.length} item{rows.length === 1 ? "" : "s"}
        </span>
      </div>

      {isLoading && !data ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Archive className="h-5 w-5" />}
          title="Nothing in this window"
          description="Adjust the range or check off some items to fill it up."
        />
      ) : (
        <ol className="space-y-5">
          {[...groups.entries()].map(([day, items]) => (
            <li key={day}>
              <h2 className="mb-2 font-serif text-lg">{format(parseISO(day), "EEEE, MMM d")}</h2>
              <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70 paper">
                {items.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[r.kind])} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm">{r.title}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <Check className="h-3 w-3" />
                        <span>{format(parseISO(r.when), "p")}</span>
                        {r.badge && <span className="uppercase tracking-wider">{r.badge}</span>}
                      </span>
                    </span>
                    {r.amount !== undefined && (
                      <span className="font-serif tabular-nums text-sm">
                        {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(r.amount)}
                      </span>
                    )}
                    <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground">
                      <Link to={r.href} aria-label={`Open ${KIND_LABEL[r.kind]}`}>
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </PageShell>
  );
}