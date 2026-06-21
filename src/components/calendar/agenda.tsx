import { format, parseISO } from "date-fns";
import { EventChip } from "./event-chip";
import type { CalendarEvent } from "./event-types";

export function Agenda({
  events, onSelect,
}: {
  events: CalendarEvent[];
  onSelect: (iso: string) => void;
}) {
  if (events.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
        Nothing scheduled in this range.
      </p>
    );
  }
  const groups = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const k = ev.date;
    const arr = groups.get(k);
    if (arr) arr.push(ev); else groups.set(k, [ev]);
  }
  const days = Array.from(groups.keys()).sort();

  return (
    <ol className="space-y-4">
      {days.map((iso) => (
        <li key={iso}>
          <button
            type="button"
            onClick={() => onSelect(iso)}
            className="mb-2 inline-flex items-baseline gap-2 text-left"
          >
            <span className="font-serif text-lg">{format(parseISO(iso), "EEEE, MMM d")}</span>
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              {groups.get(iso)!.length} item{groups.get(iso)!.length === 1 ? "" : "s"}
            </span>
          </button>
          <ul className="space-y-1">
            {groups.get(iso)!.map((ev) => (
              <li key={ev.id}><EventChip event={ev} /></li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}