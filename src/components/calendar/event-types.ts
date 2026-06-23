export type EventKind = "priority" | "expense" | "pawn" | "task";

export type CalendarEvent = {
  id: string;
  kind: EventKind;
  title: string;
  /** ISO date `YYYY-MM-DD` the event anchors to. */
  date: string;
  done: boolean;
  /** Optional money amount (expenses, pawn). */
  amount?: number;
  /** Optional sub-label (status, project, recurrence). */
  badge?: string;
  /** Where to navigate when the user wants to act on the event. */
  href: string;
};

export const KIND_LABEL: Record<EventKind, string> = {
  priority: "Priority",
  expense: "Expense",
  pawn: "One Off's",
  task: "Task",
};

/** Tailwind classes per kind. All tokens are semantic so dark mode works. */
export const KIND_DOT: Record<EventKind, string> = {
  priority: "bg-primary",
  expense: "bg-amber-500",
  pawn: "bg-rose-500",
  task: "bg-emerald-500",
};

export const KIND_CHIP: Record<EventKind, string> = {
  priority: "border-primary/40 bg-primary/10 text-foreground",
  expense: "border-amber-500/40 bg-amber-500/10 text-foreground",
  pawn: "border-rose-500/40 bg-rose-500/10 text-foreground",
  task: "border-emerald-500/40 bg-emerald-500/10 text-foreground",
};

export type RangeBundle = {
  priorities: any[];
  expenses: any[];
  pawn: any[];
  tasks: any[];
};

/**
 * Flatten the four-array server response into one chronological event stream.
 * Picks the right date column per kind, derives done/href, and includes a
 * second event for items completed inside the range when their completion
 * date differs from their due date (so the calendar can show "did it on X").
 */
export function toEvents(b: RangeBundle, includeCompleted: boolean): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const dayOf = (ts?: string | null) => (ts ? ts.slice(0, 10) : null);

  for (const p of b.priorities) {
    const due = dayOf(p.due_date);
    if (due) {
      out.push({
        id: `prio-${p.id}`, kind: "priority", title: p.title, date: due,
        done: !!p.done, badge: p.recurrence !== "none" ? p.recurrence : undefined,
        href: "/priorities",
      });
    }
    if (includeCompleted && p.done) {
      const day = dayOf(p.updated_at);
      if (day && day !== due) {
        out.push({ id: `prio-${p.id}-done`, kind: "priority", title: p.title, date: day, done: true, href: "/priorities", badge: "completed" });
      }
    }
  }
  for (const e of b.expenses) {
    const due = dayOf(e.due_date);
    if (due) {
      out.push({
        id: `exp-${e.id}`, kind: "expense", title: e.name, date: due,
        done: !!e.paid, amount: Number(e.amount), badge: e.category ?? undefined,
        href: "/expenses",
      });
    }
    if (includeCompleted && e.paid) {
      const day = dayOf(e.updated_at);
      if (day && day !== due) {
        out.push({ id: `exp-${e.id}-paid`, kind: "expense", title: e.name, date: day, done: true, amount: Number(e.amount), badge: "paid", href: "/expenses" });
      }
    }
  }
  for (const p of b.pawn) {
    const due = dayOf(p.deadline);
    if (due) {
      out.push({
        id: `pawn-${p.id}`, kind: "pawn", title: p.item, date: due,
        done: p.status !== "active", amount: Number(p.amount), badge: p.status,
        href: "/pawn",
      });
    }
    if (includeCompleted && p.status !== "active") {
      const day = dayOf(p.updated_at);
      if (day && day !== due) {
        out.push({ id: `pawn-${p.id}-closed`, kind: "pawn", title: p.item, date: day, done: true, amount: Number(p.amount), badge: p.status, href: "/pawn" });
      }
    }
  }
  for (const t of b.tasks) {
    const due = dayOf(t.due_date);
    const href = t.area === "house" ? "/house" : t.area === "business" ? "/business" : "/todo";
    if (due) {
      out.push({
        id: `task-${t.id}`, kind: "task", title: t.title, date: due,
        done: !!t.done, badge: t.project ?? t.area, href,
      });
    }
    if (includeCompleted && t.done) {
      const day = dayOf(t.updated_at);
      if (day && day !== due) {
        out.push({ id: `task-${t.id}-done`, kind: "task", title: t.title, date: day, done: true, badge: "completed", href });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Group events by ISO day for fast cell lookup. */
export function groupByDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const m = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const list = m.get(ev.date);
    if (list) list.push(ev);
    else m.set(ev.date, [ev]);
  }
  return m;
}