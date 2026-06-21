import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listByRange } from "@/lib/data.functions";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  ChevronLeft, ChevronRight, CalendarDays, Filter,
} from "lucide-react";
import {
  addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format,
  startOfMonth, startOfWeek,
} from "date-fns";
import { toIso, parseIso } from "@/lib/date-range";
import { MonthGrid } from "@/components/calendar/month-grid";
import { WeekStrip } from "@/components/calendar/week-strip";
import { Agenda } from "@/components/calendar/agenda";
import { DaySheet } from "@/components/calendar/day-sheet";
import {
  groupByDay, toEvents, KIND_LABEL, KIND_DOT, type EventKind,
} from "@/components/calendar/event-types";
import { ListSkeleton } from "@/components/list-skeleton";
import { cn } from "@/lib/utils";

const VIEW = z.enum(["month", "week", "agenda"]);
const KIND_KEY = z.enum(["prio", "exp", "pawn", "task"]);
const KIND_MAP: Record<z.infer<typeof KIND_KEY>, EventKind> = {
  prio: "priority", exp: "expense", pawn: "pawn", task: "task",
};
const SERVER_KIND: Record<EventKind, "priorities" | "expenses" | "pawn" | "tasks"> = {
  priority: "priorities", expense: "expenses", pawn: "pawn", task: "tasks",
};

const Search = z.object({
  view: fallback(VIEW, "month").default("month"),
  date: fallback(z.string(), toIso(new Date())).default(toIso(new Date())),
  kinds: fallback(z.array(KIND_KEY), ["prio", "exp", "pawn", "task"]).default(["prio", "exp", "pawn", "task"]),
  completed: fallback(z.boolean(), false).default(false),
  day: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Calendar — Atelier" }] }),
  validateSearch: zodValidator(Search),
  component: CalendarPage,
});

type Kind = z.infer<typeof KIND_KEY>;

function CalendarPage() {
  const search = Route.useSearch() as z.infer<typeof Search>;
  const { view, date, completed, day } = search;
  const kinds = search.kinds as Kind[];
  const navigate = useNavigate({ from: Route.fullPath });
  const focus = useMemo(() => parseIso(date) ?? new Date(), [date]);
  const list = useServerFn(listByRange);

  const range = useMemo(() => {
    if (view === "month") {
      return {
        from: toIso(startOfWeek(startOfMonth(focus), { weekStartsOn: 0 })),
        to: toIso(endOfWeek(endOfMonth(focus), { weekStartsOn: 0 })),
      };
    }
    if (view === "week") {
      return {
        from: toIso(startOfWeek(focus, { weekStartsOn: 0 })),
        to: toIso(endOfWeek(focus, { weekStartsOn: 0 })),
      };
    }
    // Agenda: a 60-day rolling window centered on focus.
    return { from: toIso(addDays(focus, -7)), to: toIso(addDays(focus, 53)) };
  }, [view, focus]);

  const serverKinds: Array<"priorities" | "expenses" | "pawn" | "tasks"> =
    kinds.map((k) => SERVER_KIND[KIND_MAP[k]]);

  const { data, isLoading } = useQuery({
    queryKey: ["calendar", range.from, range.to, [...serverKinds].sort().join(","), completed],
    queryFn: () => list({ data: { from: range.from, to: range.to, kinds: serverKinds as any, includeCompleted: completed } }),
    placeholderData: (prev) => prev,
  });

  const events = useMemo(() => {
    if (!data) return [];
    return toEvents(data, completed).filter((e) => kinds.includes(invertKind(e.kind)));
  }, [data, completed, kinds]);

  const byDay = useMemo(() => groupByDay(events), [events]);
  const dayEvents = day ? events.filter((e) => e.date === day) : [];

  function setSearch(patch: Record<string, unknown>) {
    navigate({ search: (prev: any) => ({ ...prev, ...patch }) });
  }

  function shift(delta: -1 | 1) {
    const next = view === "month" ? addMonths(focus, delta)
      : view === "week" ? addWeeks(focus, delta)
      : addDays(focus, delta * 14);
    setSearch({ date: toIso(next) });
  }

  // Keyboard navigation: ← → for prev/next, t for today.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === "ArrowLeft") shift(-1);
      else if (e.key === "ArrowRight") shift(1);
      else if (e.key === "t" || e.key === "T") setSearch({ date: toIso(new Date()) });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, focus]);

  const label = view === "month"
    ? format(focus, "MMMM yyyy")
    : view === "week"
      ? `${format(startOfWeek(focus, { weekStartsOn: 0 }), "MMM d")} – ${format(endOfWeek(focus, { weekStartsOn: 0 }), "MMM d")}`
      : "Upcoming";

  function toggleKind(k: Kind) {
    const next: Kind[] = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k];
    setSearch({ kinds: next.length === 0 ? (["prio", "exp", "pawn", "task"] as Kind[]) : next });
  }

  return (
    <PageShell
      title="Calendar"
      subtitle="Plan forward, look back."
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-md border border-border/60 bg-card p-0.5">
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => shift(-1)} aria-label="Previous">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" className="h-9" onClick={() => setSearch({ date: toIso(new Date()) })}>
            Today
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => shift(1)} aria-label="Next">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <span className="font-serif text-lg sm:text-xl">{label}</span>
        <input
          type="date"
          value={date}
          onChange={(e) => setSearch({ date: e.target.value || toIso(new Date()) })}
          className="ml-auto h-9 rounded-md border border-border/60 bg-card px-2 text-sm"
          aria-label="Jump to date"
        />
        <ToggleGroup
          type="single"
          value={view}
          onValueChange={(v) => v && setSearch({ view: v })}
          className="h-9"
        >
          <ToggleGroupItem value="month" className="h-9 px-3 text-xs uppercase tracking-wider">Month</ToggleGroupItem>
          <ToggleGroupItem value="week" className="h-9 px-3 text-xs uppercase tracking-wider">Week</ToggleGroupItem>
          <ToggleGroupItem value="agenda" className="h-9 px-3 text-xs uppercase tracking-wider">Agenda</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-border/40 bg-card/50 px-2 py-1.5">
        <Filter className="h-3.5 w-3.5 text-muted-foreground" />
        {(["prio", "exp", "pawn", "task"] as const).map((k) => {
          const ek = KIND_MAP[k];
          const active = kinds.includes(k);
          return (
            <button
              key={k}
              type="button"
              onClick={() => toggleKind(k)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition",
                active
                  ? "border-border bg-background text-foreground"
                  : "border-transparent bg-muted/40 text-muted-foreground hover:bg-muted",
              )}
              aria-pressed={active}
            >
              <span className={cn("h-2 w-2 rounded-full", KIND_DOT[ek])} />
              {KIND_LABEL[ek]}
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-2">
          <Label htmlFor="show-completed" className="text-xs text-muted-foreground">
            Show completed
          </Label>
          <Switch
            id="show-completed"
            checked={completed}
            onCheckedChange={(v) => setSearch({ completed: !!v })}
          />
        </div>
      </div>

      {isLoading && !data ? (
        <ListSkeleton />
      ) : view === "month" ? (
        <MonthGrid focus={focus} byDay={byDay} selected={day} onSelect={(iso) => setSearch({ day: iso })} />
      ) : view === "week" ? (
        <WeekStrip focus={focus} byDay={byDay} selected={day} onSelect={(iso) => setSearch({ day: iso })} />
      ) : (
        <Agenda events={events} onSelect={(iso) => setSearch({ day: iso })} />
      )}

      <p className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground">
        <CalendarDays className="h-3 w-3" />
        Use ← → to navigate, T to jump to today.
      </p>

      <DaySheet
        date={day ?? null}
        events={dayEvents}
        open={!!day}
        onOpenChange={(o) => { if (!o) setSearch({ day: undefined }); }}
      />
    </PageShell>
  );
}

function invertKind(k: EventKind): z.infer<typeof KIND_KEY> {
  return k === "priority" ? "prio" : k === "expense" ? "exp" : k === "pawn" ? "pawn" : "task";
}