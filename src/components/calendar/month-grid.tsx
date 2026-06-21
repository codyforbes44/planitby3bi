import { useMemo } from "react";
import {
  startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval,
  format, isSameMonth, isToday,
} from "date-fns";
import { cn } from "@/lib/utils";
import { toIso } from "@/lib/date-range";
import { EventChip } from "./event-chip";
import type { CalendarEvent } from "./event-types";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function MonthGrid({
  focus, byDay, selected, onSelect,
}: {
  focus: Date;
  byDay: Map<string, CalendarEvent[]>;
  selected?: string;
  onSelect: (iso: string) => void;
}) {
  const days = useMemo(() => {
    const s = startOfWeek(startOfMonth(focus), { weekStartsOn: 0 });
    const e = endOfWeek(endOfMonth(focus), { weekStartsOn: 0 });
    return eachDayOfInterval({ start: s, end: e });
  }, [focus]);

  return (
    <div className="overflow-hidden rounded-lg border border-border/60 bg-card/70 paper">
      <div className="grid grid-cols-7 border-b border-border/60 bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
        {WEEKDAYS.map((d, i) => (
          <div key={`${d}-${i}`} className="px-2 py-1.5 text-center">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 auto-rows-[minmax(5.5rem,1fr)]">
        {days.map((d) => {
          const iso = toIso(d);
          const inMonth = isSameMonth(d, focus);
          const events = byDay.get(iso) ?? [];
          const visible = events.slice(0, 3);
          const overflow = events.length - visible.length;
          const isSelected = selected === iso;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(iso)}
              aria-label={`${format(d, "EEEE MMMM d")} — ${events.length} events`}
              className={cn(
                "flex flex-col items-stretch border-b border-r border-border/40 p-1 text-left text-xs transition",
                "hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                !inMonth && "bg-muted/10 text-muted-foreground/60",
                isSelected && "bg-primary/5 ring-1 ring-primary/40",
              )}
            >
              <span className="mb-1 flex items-center justify-between">
                <span
                  className={cn(
                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] tabular-nums",
                    isToday(d) && "bg-primary text-primary-foreground font-semibold",
                  )}
                >
                  {format(d, "d")}
                </span>
              </span>
              <span className="flex flex-1 flex-col gap-0.5">
                {visible.map((ev) => <EventChip key={ev.id} event={ev} dense />)}
                {overflow > 0 && (
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    +{overflow} more
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}