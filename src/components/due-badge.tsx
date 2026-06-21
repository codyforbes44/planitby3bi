import { differenceInCalendarDays, parseISO } from "date-fns";

export function DueBadge({ date }: { date: string | null | undefined }) {
  if (!date) return null;
  const days = differenceInCalendarDays(parseISO(date), new Date());
  let tone: "danger" | "warn" | "muted" = "muted";
  let label: string;
  let aria: string;
  if (days < 0) { tone = "danger"; label = `${-days}d overdue`; aria = `${-days} days overdue`; }
  else if (days === 0) { tone = "danger"; label = "today"; aria = "Due today"; }
  else if (days === 1) { tone = "warn"; label = "tomorrow"; aria = "Due tomorrow"; }
  else if (days <= 7) { tone = "warn"; label = `in ${days}d`; aria = `Due in ${days} days`; }
  else { label = `in ${days}d`; aria = `Due in ${days} days`; }
  return (
    <span
      aria-label={aria}
      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
        tone === "danger" ? "bg-destructive/15 text-destructive" :
        tone === "warn" ? "bg-primary/15 text-primary" :
        "bg-muted text-muted-foreground"
      }`}
    >{label}</span>
  );
}