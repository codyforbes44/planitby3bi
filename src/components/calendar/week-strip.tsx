import { useMemo } from "react";
import { startOfWeek, endOfWeek, eachDayOfInterval, format, isToday } from "date-fns";
import { cn } from "@/lib/utils";
import { toIso } from "@/lib/date-range";
import { EventChip } from "./event-chip";
import type { CalendarEvent } from "./event-types";

export function WeekStrip({
  focus, byDay, selected, onSelect,
}: {
  focus: Date;
  byDay: Map<string, CalendarEvent[]>;
  selected?: string;
  onSelect: (iso: string) => void;
}) {
  const days = useMemo(() => {
    const s = startOfWeek(focus, { weekStartsOn: 0 });
    const e = endOfWeek(focus, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: s, end: e });
  }, [focus]);

  return (
    <div className="grid gap-2 sm:grid-cols-7">
      {days.map((d) => {
        const iso = toIso(d);
        const events = byDay.get(iso) ?? [];
        const due = events.filter((e) => e.amount !== undefined).reduce((s, e) => s + (e.amount ?? 0), 0);
        const isSel = selected === iso;
        return (
          <button
            key={iso}
            type="button"
            onClick={() => onSelect(iso)}
            className={cn(
              "flex min-h-[8rem] flex-col rounded-lg border border-border/60 bg-card/70 p-2 text-left paper transition",
              "hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSel && "ring-1 ring-primary/40",
            )}
          >
            <header className="mb-2 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {format(d, "EEE")}
              </span>
              <span
                className={cn(
                  "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums",
                  isToday(d) && "bg-primary text-primary-foreground font-semibold",
                )}
              >
                {format(d, "d")}
              </span>
            </header>
            <div className="flex flex-1 flex-col gap-1">
              {events.length === 0 ? (
                <p className="text-[11px] text-muted-foreground/60">—</p>
              ) : (
                events.slice(0, 5).map((ev) => <EventChip key={ev.id} event={ev} />)
              )}
              {events.length > 5 && (
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  +{events.length - 5} more
                </span>
              )}
            </div>
            {due > 0 && (
              <footer className="mt-2 border-t border-border/40 pt-1 text-right text-[11px] font-serif tabular-nums text-muted-foreground">
                {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(due)}
              </footer>
            )}
          </button>
        );
      })}
    </div>
  );
}