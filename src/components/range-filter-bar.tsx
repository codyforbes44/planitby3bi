import { useState } from "react";
import { RangePicker, type RangeValue } from "./range-picker";
import { resolveRange, type ResolvedRange } from "@/lib/date-range";

/**
 * Headless hook backing a `<RangePicker>` placed next to a list toolbar.
 * Owns the preset + custom range, exposes the resolved ISO window for the
 * caller to filter rows with `inRange()`.
 */
export function useRangeFilter(initial: RangeValue = { preset: "all" }) {
  const [value, setValue] = useState<RangeValue>(initial);
  const resolved: ResolvedRange = resolveRange(value.preset, { from: value.from, to: value.to });
  return { value, setValue, resolved };
}

export function RangeFilterBar({
  value, onChange, count,
}: {
  value: RangeValue;
  onChange: (v: RangeValue) => void;
  count?: number;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <RangePicker value={value} onChange={onChange} />
      {typeof count === "number" && (
        <span className="text-xs text-muted-foreground">
          {count} in range
        </span>
      )}
    </div>
  );
}