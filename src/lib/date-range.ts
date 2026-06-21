import {
  startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth,
  subDays, formatISO, parseISO, isValid,
} from "date-fns";

export type RangePreset = "all" | "today" | "week" | "month" | "30d" | "custom";

export type ResolvedRange = { from: string; to: string } | null;

/** ISO date `YYYY-MM-DD`. */
export function toIso(d: Date): string {
  return formatISO(d, { representation: "date" });
}

export function parseIso(s: string | undefined): Date | null {
  if (!s) return null;
  const d = parseISO(s);
  return isValid(d) ? d : null;
}

/**
 * Resolve a preset (and optional custom anchors) to an inclusive ISO date range.
 * Returns null for "all" so callers can short-circuit filtering.
 */
export function resolveRange(
  preset: RangePreset,
  custom?: { from?: string; to?: string },
  now: Date = new Date(),
): ResolvedRange {
  switch (preset) {
    case "all":
      return null;
    case "today":
      return { from: toIso(startOfDay(now)), to: toIso(endOfDay(now)) };
    case "week": {
      const s = startOfWeek(now, { weekStartsOn: 0 });
      const e = endOfWeek(now, { weekStartsOn: 0 });
      return { from: toIso(s), to: toIso(e) };
    }
    case "month":
      return { from: toIso(startOfMonth(now)), to: toIso(endOfMonth(now)) };
    case "30d":
      return { from: toIso(subDays(now, 29)), to: toIso(endOfDay(now)) };
    case "custom": {
      const f = parseIso(custom?.from);
      const t = parseIso(custom?.to);
      if (!f || !t) return null;
      return { from: toIso(f), to: toIso(t) };
    }
  }
}

export const PRESET_LABEL: Record<RangePreset, string> = {
  all: "All time",
  today: "Today",
  week: "This week",
  month: "This month",
  "30d": "Last 30 days",
  custom: "Custom…",
};

/** Returns true if an ISO date string falls inside the range (inclusive). */
export function inRange(date: string | null | undefined, range: ResolvedRange): boolean {
  if (!range) return true;
  if (!date) return false;
  return date >= range.from && date <= range.to;
}