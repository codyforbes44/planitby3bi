import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventChip } from "./event-chip";
import { KIND_LABEL, type CalendarEvent } from "./event-types";

export function DaySheet({
  date, events, open, onOpenChange,
}: {
  date: string | null;
  events: CalendarEvent[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const grouped = events.reduce<Record<string, CalendarEvent[]>>((m, ev) => {
    (m[ev.kind] ??= []).push(ev);
    return m;
  }, {});
  const kinds = Object.keys(grouped) as Array<CalendarEvent["kind"]>;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-md overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-serif text-xl">
            {date ? format(parseISO(date), "EEEE, MMMM d") : ""}
          </SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-5">
          {kinds.length === 0 && (
            <p className="text-sm text-muted-foreground">Nothing scheduled on this day.</p>
          )}
          {kinds.map((k) => (
            <section key={k}>
              <header className="mb-2 flex items-center justify-between">
                <h3 className="text-xs uppercase tracking-wider text-muted-foreground">
                  {KIND_LABEL[k]}
                </h3>
                <Button asChild variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                  <Link to={grouped[k][0]!.href} onClick={() => onOpenChange(false)}>
                    Open <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </Button>
              </header>
              <ul className="space-y-1">
                {grouped[k].map((ev) => (
                  <li key={ev.id}><EventChip event={ev} /></li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}