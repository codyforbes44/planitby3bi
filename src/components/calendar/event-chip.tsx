import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { KIND_CHIP, KIND_DOT, type CalendarEvent } from "./event-types";

function money(n?: number) {
  if (n === undefined) return "";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

export function EventChip({ event, dense }: { event: CalendarEvent; dense?: boolean }) {
  return (
    <span
      className={cn(
        "flex w-full items-center gap-1 truncate rounded-sm border px-1.5 text-[11px] leading-5",
        KIND_CHIP[event.kind],
        event.done && "opacity-60 line-through decoration-1",
        dense ? "py-0" : "py-0.5",
      )}
      title={event.title}
    >
      {event.done
        ? <Check className="h-3 w-3 shrink-0" />
        : <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", KIND_DOT[event.kind])} />}
      <span className="truncate">{event.title}</span>
      {event.amount !== undefined && (
        <span className="ml-auto pl-1 font-serif tabular-nums">{money(event.amount)}</span>
      )}
    </span>
  );
}