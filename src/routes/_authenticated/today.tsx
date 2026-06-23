import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getDashboard, getRolloverPreview, togglePaid, toggleTask, updatePriority, upsertPawn,
} from "@/lib/data.functions";
import { differenceInCalendarDays, format, parseISO, formatDistanceToNow } from "date-fns";
import {
  Star, Coins, Receipt, ListChecks, ArrowRight, Activity, CalendarClock, Wand2, Check, RefreshCw,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useMemo, useState } from "react";

export const Route = createFileRoute("/_authenticated/today")({
  head: () => ({ meta: [{ title: "Today — plan.It" }] }),
  component: Today,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function Today() {
  const qc = useQueryClient();
  const get = useServerFn(getDashboard);
  const { data, isLoading } = useQuery({ queryKey: ["dashboard"], queryFn: () => get({}) });
  const getRoll = useServerFn(getRolloverPreview);
  const browserTz = useMemo(() => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
  }, []);
  const [tz, setTz] = useState<string>(browserTz);
  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem("rolloverTz") : null;
    if (saved) setTz(saved);
  }, []);
  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem("rolloverTz", tz);
  }, [tz]);
  const tzOptions = useMemo(() => {
    try {
      const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
      if (all && all.length) return all;
    } catch { /* fall through */ }
    return Array.from(new Set(["UTC", browserTz]));
  }, [browserTz]);
  const { data: roll } = useQuery({
    queryKey: ["rollover-preview", tz],
    queryFn: () => getRoll({ data: { tz } }),
  });
  const inv = () => {
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["priorities"] });
    qc.invalidateQueries({ queryKey: ["expenses"] });
    qc.invalidateQueries({ queryKey: ["pawn"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
  };

  const pay = useServerFn(togglePaid);
  const tt = useServerFn(toggleTask);
  const up = useServerFn(updatePriority);
  const upPawn = useServerFn(upsertPawn);
  const payM = useMutation({ mutationFn: (id: string) => pay({ data: { id, paid: true } }), onSuccess: inv });
  const taskM = useMutation({ mutationFn: (id: string) => tt({ data: { id, done: true } }), onSuccess: inv });
  const prioM = useMutation({ mutationFn: (id: string) => up({ data: { id, done: true } }), onSuccess: inv });
  const pawnM = useMutation({
    mutationFn: (row: any) => upPawn({ data: { id: row.id, item: row.item, amount: Number(row.amount), status: "redeemed" } }),
    onSuccess: inv,
  });

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const priorities = (data?.priorities ?? []).filter((p) => !p.done);
  const pawn = (data?.pawn ?? []).filter((p) => p.status === "active")
    .slice().sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  const expenses = (data?.expenses ?? []).filter((e) => !e.paid);
  const tasks = (data?.tasks ?? []).filter((t) => !t.done);
  const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);

  type UpItem = { id: string; section: string; title: string; date: string; href: string };
  const upcoming: UpItem[] = [];
  for (const e of expenses) if (e.due_date) upcoming.push({ id: `e-${e.id}`, section: "Expense", title: `${e.name} · ${fmt(Number(e.amount))}`, date: e.due_date, href: "/expenses" });
  for (const t of tasks) if (t.due_date) upcoming.push({ id: `t-${t.id}`, section: t.area, title: t.title, date: t.due_date, href: `/area/${t.area}` });
  for (const p of pawn) if (p.deadline) upcoming.push({ id: `p-${p.id}`, section: "One Off's", title: p.item, date: p.deadline, href: "/pawn" });
  for (const pr of priorities) if (pr.due_date) upcoming.push({ id: `pr-${pr.id}`, section: "Priority", title: pr.title, date: pr.due_date, href: "/priorities" });
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  const upcoming7 = upcoming.filter((u) => {
    const d = differenceInCalendarDays(parseISO(u.date), now);
    return d >= 0 && d <= 7;
  }).slice(0, 8);

  type Sug = { id: string; label: string; action: () => void };
  const suggestions: Sug[] = [];
  for (const p of pawn) {
    if (p.deadline && differenceInCalendarDays(parseISO(p.deadline), now) <= 1) {
      suggestions.push({ id: `pawn-${p.id}`, label: `Redeem ${p.item} ($${Number(p.amount).toFixed(0)})`, action: () => pawnM.mutate(p) });
    }
  }
  for (const e of expenses) {
    if (e.due_date && differenceInCalendarDays(parseISO(e.due_date), now) <= 0) {
      suggestions.push({ id: `exp-${e.id}`, label: `Pay ${e.name} (${fmt(Number(e.amount))})`, action: () => payM.mutate(e.id) });
    }
  }
  if (priorities[0]) suggestions.push({ id: `prio-${priorities[0].id}`, label: `Finish top priority: ${priorities[0].title}`, action: () => prioM.mutate(priorities[0].id) });
  for (const t of tasks) {
    if (t.due_date && differenceInCalendarDays(parseISO(t.due_date), now) < 0) {
      suggestions.push({ id: `task-${t.id}`, label: `Overdue: ${t.title}`, action: () => taskM.mutate(t.id) });
      if (suggestions.length >= 6) break;
    }
  }

  const top = suggestions[0];
  const rest = suggestions.slice(1, 4);

  const changed = data?.changed;
  const changedItems: { id: string; label: string; when: string; section: string }[] = [];
  for (const r of changed?.priorities ?? []) changedItems.push({ id: `cp-${r.id}`, label: r.done ? `Completed "${r.title}"` : `Updated "${r.title}"`, when: r.updated_at, section: "Priority" });
  for (const r of changed?.expenses ?? []) changedItems.push({ id: `ce-${r.id}`, label: r.paid ? `Paid "${r.name}"` : `Updated "${r.name}"`, when: r.updated_at, section: "Expense" });
  for (const r of changed?.pawn ?? []) changedItems.push({ id: `cw-${r.id}`, label: `${r.status === "redeemed" ? "Redeemed" : "Updated"} "${r.item}"`, when: r.updated_at, section: "One Off's" });
  for (const r of changed?.tasks ?? []) changedItems.push({ id: `ct-${r.id}`, label: r.done ? `Completed "${r.title}"` : `Updated "${r.title}"`, when: r.updated_at, section: r.area });
  changedItems.sort((a, b) => b.when.localeCompare(a.when));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-5 sm:px-6 sm:pt-8 md:pb-10">
      <header className="mb-6 sm:mb-8">
        <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground sm:text-xs">
          {format(now, "EEEE · MMMM d")}
        </div>
        <h1 className="mt-1 font-serif text-3xl tracking-tight sm:text-5xl">{greeting}.</h1>
      </header>

      <section aria-labelledby="rn" className="mb-6">
        <h2 id="rn" className="sr-only">Right now</h2>
        {isLoading ? (
          <Skeleton className="h-28 w-full rounded-2xl" />
        ) : top ? (
          <div className="overflow-hidden rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5 paper">
            <div className="text-[10px] uppercase tracking-[0.2em] text-primary">Right now</div>
            <div className="mt-1 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-serif text-lg leading-snug sm:text-xl">{top.label}</p>
                {rest.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {rest.map((s) => (
                      <li key={s.id}>
                        <button onClick={s.action} className="rounded-full border border-border/60 bg-card/70 px-3 py-1 text-xs hover:border-primary/40">
                          {s.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button onClick={top.action} aria-label="Mark done"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:opacity-90">
                <Check className="h-5 w-5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-border/60 bg-card/70 p-4 paper">
            <p className="font-serif text-lg">A clean canvas.</p>
            <p className="text-sm text-muted-foreground">Pick the one thing that moves the day.</p>
          </div>
        )}
      </section>

      <div className="grid gap-3 sm:gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Upcoming · 7 days" icon={<CalendarClock className="h-4 w-4" />} href="/calendar">
          {isLoading ? <CardSkeleton /> : upcoming7.length === 0 ? (
            <Empty text="Clear week ahead." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {upcoming7.map((u) => {
                const d = differenceInCalendarDays(parseISO(u.date), now);
                const when = d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d}d`;
                return (
                  <li key={u.id} className="flex items-center justify-between gap-2">
                    <span className="truncate min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2">{u.section}</span>
                      {u.title}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{when}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Activity · 24h" icon={<Activity className="h-4 w-4" />} href="/today">
          {isLoading ? <CardSkeleton /> : changedItems.length === 0 ? (
            <Empty text="No updates yet today." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {changedItems.slice(0, 6).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="truncate min-w-0">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2">{c.section}</span>
                    {c.label}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(parseISO(c.when), { addSuffix: true })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Suggestions" icon={<Wand2 className="h-4 w-4" />} href="/today">
          {isLoading ? <CardSkeleton /> : suggestions.length === 0 ? (
            <Empty text="Nothing pressing." />
          ) : (
            <ul className="space-y-2">
              {suggestions.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-start gap-3 text-sm">
                  <button onClick={s.action} className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-primary/40 text-primary hover:bg-primary/10" aria-label="Do it">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-0 flex-1">{s.label}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Priorities" icon={<Star className="h-4 w-4" />} href="/priorities">
          {isLoading ? <CardSkeleton /> : priorities.length === 0 ? (
            <Empty text="No priorities yet." />
          ) : (
            <ol className="space-y-2">
              {priorities.slice(0, 5).map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 text-sm">
                  <span className="w-5 font-serif text-primary">{i + 1}.</span>
                  <span className="truncate min-w-0">{p.title}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="One Off's — redeem soon" icon={<Coins className="h-4 w-4" />} href="/pawn">
          {isLoading ? <CardSkeleton /> : pawn.length === 0 ? (
            <Empty text="No one off's yet." />
          ) : (
            <ul className="space-y-2">
              {pawn.slice(0, 4).map((p) => {
                const days = p.deadline ? differenceInCalendarDays(parseISO(p.deadline), now) : null;
                const tone = days === null ? "muted" : days < 0 ? "danger" : days <= 1 ? "danger" : days <= 7 ? "warn" : "muted";
                const label = days === null ? "—" : days < 0 ? `${-days}d overdue` : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days}d`;
                return (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate min-w-0 flex-1">{p.item}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
                      tone === "danger" ? "bg-destructive/15 text-destructive" :
                      tone === "warn" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                    }`}>{label}</span>
                    <span className="w-12 shrink-0 text-right font-serif">${Number(p.amount).toFixed(0)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Expenses still due" icon={<Receipt className="h-4 w-4" />} href="/expenses">
          <div className="mb-2 flex items-baseline justify-between">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Total</div>
            <div className="font-serif text-2xl text-primary sm:text-3xl">{fmt(expenseTotal)}</div>
          </div>
          {isLoading ? <CardSkeleton /> : (
            <ul className="space-y-1.5 text-sm">
              {expenses.slice(0, 4).map((e) => (
                <li key={e.id} className="flex justify-between text-muted-foreground">
                  <span className="truncate min-w-0">{e.name}</span>
                  <span className="shrink-0 font-medium text-foreground">{fmt(Number(e.amount))}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Tasks for today" icon={<ListChecks className="h-4 w-4" />} href="/calendar">
          {(() => {
            const dueToday = tasks.filter((t) => t.due_date && differenceInCalendarDays(parseISO(t.due_date), now) === 0);
            if (isLoading) return <CardSkeleton />;
            return dueToday.length === 0 ? (
              <Empty text="Nothing scheduled for today." />
            ) : (
              <ul className="space-y-1.5 text-sm">
                {dueToday.map((t) => (
                  <li key={t.id} className="flex justify-between gap-2">
                    <span className="truncate min-w-0">{t.title}</span>
                    <span className="shrink-0 text-xs uppercase text-muted-foreground">{t.area}</span>
                  </li>
                ))}
              </ul>
            );
          })()}
        </Card>

        <Card title="Rolling forward overnight" icon={<RefreshCw className="h-4 w-4" />} href="/calendar">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground shrink-0">Timezone</span>
            <Select value={tz} onValueChange={setTz}>
              <SelectTrigger className="h-7 text-xs">
                <SelectValue placeholder="Timezone" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {tzOptions.map((z) => (
                  <SelectItem key={z} value={z} className="text-xs">{z}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(() => {
            const items: { id: string; section: string; title: string; from: string; to: string; cadence: string }[] = [];
            for (const r of roll?.priorities ?? []) items.push({ id: `rp-${r.id}`, section: "Priority", title: r.title, from: r.due_date as string, to: r.next_due, cadence: r.recurrence as string });
            for (const r of roll?.tasks ?? []) items.push({ id: `rt-${r.id}`, section: (r.area as string) ?? "Task", title: r.title, from: r.due_date as string, to: r.next_due, cadence: r.recurrence as string });
            for (const r of roll?.expenses ?? []) items.push({ id: `re-${r.id}`, section: "Expense", title: `${r.name} · ${fmt(Number(r.amount))}`, from: r.due_date as string, to: r.next_due, cadence: r.recurrence as string });
            if (!roll) return <CardSkeleton />;
            if (items.length === 0) return <Empty text="Nothing to roll forward." />;
            const localCron = (() => {
              try {
                // 00:10 UTC today, rendered in the chosen tz.
                const d = new Date();
                d.setUTCHours(0, 10, 0, 0);
                return new Intl.DateTimeFormat(undefined, {
                  timeZone: tz, hour: "2-digit", minute: "2-digit", timeZoneName: "short",
                }).format(d);
              } catch { return "00:10 UTC"; }
            })();
            return (
              <>
                <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                  {items.length} item{items.length === 1 ? "" : "s"} · advances at {localCron}
                </div>
                <ul className="space-y-1.5 text-sm">
                  {items.slice(0, 6).map((it) => (
                    <li key={it.id} className="flex items-center justify-between gap-2">
                      <span className="truncate min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2">{it.section}</span>
                        {it.title}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {it.from} <ArrowRight className="inline h-3 w-3" /> {it.to}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            );
          })()}
        </Card>
      </div>
    </div>
  );
}

function Card({ title, icon, href, children }: { title: string; icon: React.ReactNode; href: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card/70 p-4 paper sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium min-w-0">
          <span className="text-primary shrink-0">{icon}</span>
          <span className="truncate">{title}</span>
        </div>
        <Link to={href} className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          open <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      {children}
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-4 w-3/5" />
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="text-sm italic text-muted-foreground">{text}</div>;
}