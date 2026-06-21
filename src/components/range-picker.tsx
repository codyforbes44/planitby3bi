import { useState } from "react";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { CalendarRange, X } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import {
  PRESET_LABEL, parseIso, toIso, type RangePreset,
} from "@/lib/date-range";

export type RangeValue = {
  preset: RangePreset;
  from?: string;
  to?: string;
};

const PRESETS: RangePreset[] = ["all", "today", "week", "month", "30d", "custom"];

/**
 * Compact range selector. The popover hosts the preset list plus an inline
 * calendar that activates when the user picks "Custom…". Callers control all
 * state (typically backed by URL search params) — this component is pure UI.
 */
export function RangePicker({
  value, onChange, align = "start",
}: {
  value: RangeValue;
  onChange: (v: RangeValue) => void;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const customFrom = parseIso(value.from) ?? undefined;
  const customTo = parseIso(value.to) ?? undefined;

  const label =
    value.preset === "custom"
      ? customFrom && customTo
        ? `${format(customFrom, "MMM d")} – ${format(customTo, "MMM d")}`
        : "Custom range…"
      : PRESET_LABEL[value.preset];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-10 gap-2 bg-card">
          <CalendarRange className="h-4 w-4" />
          <span className="truncate max-w-[10rem]">{label}</span>
          {value.preset !== "all" && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear range"
              onClick={(e) => { e.stopPropagation(); onChange({ preset: "all" }); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onChange({ preset: "all" }); } }}
              className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-0">
        <div className="flex">
          <ul className="w-36 border-r border-border/60 p-1">
            {PRESETS.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => {
                    if (p !== "custom") {
                      onChange({ preset: p });
                      setOpen(false);
                    } else {
                      onChange({ ...value, preset: "custom" });
                    }
                  }}
                  className={cn(
                    "w-full rounded-md px-3 py-2 text-left text-sm hover:bg-muted",
                    value.preset === p && "bg-muted font-medium",
                  )}
                >
                  {PRESET_LABEL[p]}
                </button>
              </li>
            ))}
          </ul>
          {value.preset === "custom" && (
            <div className="p-2 pointer-events-auto">
              <Calendar
                mode="range"
                numberOfMonths={1}
                selected={{ from: customFrom, to: customTo }}
                onSelect={(r) => {
                  onChange({
                    preset: "custom",
                    from: r?.from ? toIso(r.from) : undefined,
                    to: r?.to ? toIso(r.to) : undefined,
                  });
                  if (r?.from && r?.to) setOpen(false);
                }}
                className="pointer-events-auto"
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}