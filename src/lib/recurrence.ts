import { addDays, addMonths, addWeeks, addYears, parseISO, format } from "date-fns";

export type Recurrence = "none" | "daily" | "weekly" | "monthly" | "yearly";

export function advance(dateISO: string | null | undefined, r: Recurrence): string | null {
  if (!dateISO || r === "none") return null;
  const base = parseISO(dateISO);
  const next =
    r === "daily" ? addDays(base, 1) :
    r === "weekly" ? addWeeks(base, 1) :
    r === "yearly" ? addYears(base, 1) :
    addMonths(base, 1);
  return format(next, "yyyy-MM-dd");
}

export const RECURRENCE_OPTIONS: { value: Recurrence; label: string }[] = [
  { value: "none", label: "One-off" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];