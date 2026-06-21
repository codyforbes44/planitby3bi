import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getDashboard, togglePaid, toggleTask, updatePriority, upsertPawn,
} from "@/lib/data.functions";
import { differenceInCalendarDays, format, parseISO, formatDistanceToNow } from "date-fns";
import {
  Star, Coins, Receipt, ListChecks, ArrowRight, Sparkles, Activity, CalendarClock, Wand2, Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({ meta: [{ title: "Today — Atelier" }] }),
  component: Today,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function Today() {
  const qc = useQueryClient();
  const get = useServerFn(getDashboard);
  const { data } = useQuery({ queryKey: ["dashboard"], queryFn: () => get({}) });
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
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";

  const priorities = (data?.priorities ?? []).filter((p) => !p.done);
  const pawn = (data?.pawn ?? []).filter((p) => p.status === "active").slice().sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  const expenses = (data?.expenses ?? []).filter((e) => !e.paid);
  const tasks = (data?.tasks ?? []).filter((t) => !t.done);

  const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const pawnUrgent = pawn.filter((p) => p.deadline && differenceInCalendarDays(parseISO(p.deadline), now) <= 7);

  // Upcoming next 7 days, union across types
  type UpItem = { id: string; section: string; title: string; date: string; href: string };
  const upcoming: UpItem[] = [];
  for (const e of expenses) if (e.due_date) upcoming.push({ id: `e-${e.id}`, section: "Expense", title: `${e.name} · ${fmt(Number(e.amount))}`, date: e.due_date, href: "/expenses" });
  for (const t of tasks) if (t.due_date) upcoming.push({ id: `t-${t.id}`, section: t.area, title: t.title, date: t.due_date, href: `/${t.area}` });
  for (const p of pawn) if (p.deadline) upcoming.push({ id: `p-${p.id}`, section: "Pawn", title: p.item, date: p.deadline, href: "/pawn" });
  for (const pr of priorities) if (pr.due_date) upcoming.push({ id: `pr-${pr.id}`, section: "Priority", title: pr.title, date: pr.due_date, href: "/priorities" });
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  const upcoming7 = upcoming.filter((u) => {
    const d = differenceInCalendarDays(parseISO(u.date), now);
    return d >= 0 && d <= 7;
  }).slice(0, 8);

  // Suggested next actions (deterministic)
  type Sug = { id: string; label: string; action: () => void };
  const suggestions: Sug[] = [];
  for (const p of pawn) {
    if (p.deadline && differenceInCalendarDays(parseISO(p.deadline), now) <= 1) {
      suggestions.push({ id: `pawn-${p.id}`, label: `Redeem ${p.item} ($${Number(p.amount).toFixed(0)}) — ${p.deadline}`, action: () => pawnM.mutate(p) });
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
      suggestions.push({ id: `task-${t.id}`, label: `Overdue task: ${t.title}`, action: () => taskM.mutate(t.id) });
      if (suggestions.length >= 6) break;
    }
  }

  // What changed in last 24h
  const changed = data?.changed;
  const changedItems: { id: string; label: string; when: string; section: string }[] = [];
  for (const r of changed?.priorities ?? []) changedItems.push({ id: `cp-${r.id}`, label: r.done ? `Completed "${r.title}"` : `Updated "${r.title}"`, when: r.updated_at, section: "Priority" });
  for (const r of changed?.expenses ?? []) changedItems.push({ id: `ce-${r.id}`, label: r.paid ? `Paid "${r.name}"` : `Updated "${r.name}"`, when: r.updated_at, section: "Expense" });
  for (const r of changed?.pawn ?? []) changedItems.push({ id: `cw-${r.id}`, label: `${r.status === "redeemed" ? "Redeemed" : "Updated"} "${r.item}"`, when: r.updated_at, section: "Pawn" });
  for (const r of changed?.tasks ?? []) changedItems.push({ id: `ct-${r.id}`, label: r.done ? `Completed "${r.title}"` : `Updated "${r.title}"`, when: r.updated_at, section: r.area });
  changedItems.sort((a, b) => b.when.localeCompare(a.when));

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <div className="mb-10">
        <div className="text-xs uppercase tracking-[0.25em] text-muted-foreground">
          {format(now, "EEEE · MMMM d, yyyy")}
        </div>
        <h1 className="mt-1 font-serif text-5xl tracking-tight">{greeting}.</h1>
        <p className="mt-3 text-sm text-muted-foreground max-w-xl">
          {pawnUrgent.length > 0
            ? `${pawnUrgent.length} pawn ${pawnUrgent.length === 1 ? "item expires" : "items expire"} within a week. Worth a look.`
            : "A clean canvas. Pick the one thing that moves the day."}
        </p>
      </div>

      {/* Suggestions / Upcoming / Changed */}
      <div className="mb-8 grid gap-5 md:grid-cols-3">
        <Card title="Next actions" icon={<Wand2 className="h-4 w-4" />} href="/assistant">
          {suggestions.length === 0 ? (
            <Empty text="Nothing pressing." />
          ) : (
            <ul className="space-y-2">
              {suggestions.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-start gap-2 text-sm">
                  <button onClick={s.action} className="mt-0.5 shrink-0 rounded border border-primary/40 text-primary p-0.5 hover:bg-primary/10" aria-label="Do it">
                    <Check className="h-3 w-3" />
                  </button>
                  <span className="flex-1">{s.label}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Upcoming · 7 days" icon={<CalendarClock className="h-4 w-4" />} href="/todo">
          {upcoming7.length === 0 ? (
            <Empty text="Clear week ahead." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {upcoming7.map((u) => {
                const d = differenceInCalendarDays(parseISO(u.date), now);
                const when = d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d}d`;
                return (
                  <li key={u.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2">{u.section}</span>
                      {u.title}
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">{when}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title="What changed · 24h" icon={<Activity className="h-4 w-4" />} href="/">
          {changedItems.length === 0 ? (
            <Empty text="No updates yet today." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {changedItems.slice(0, 6).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-2">{c.section}</span>
                    {c.label}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">{formatDistanceToNow(parseISO(c.when), { addSuffix: true })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Priorities */}
        <Card title="Priorities" icon={<Star className="h-4 w-4" />} href="/priorities">
          {priorities.length === 0 ? (
            <Empty text="No priorities yet." />
          ) : (
            <ol className="space-y-2">
              {priorities.slice(0, 5).map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 text-sm">
                  <span className="font-serif text-primary w-5">{i + 1}.</span>
                  <span className="truncate">{p.title}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {/* Pawn */}
        <Card title="Pawn — redeem soon" icon={<Coins className="h-4 w-4" />} href="/pawn">
          {pawn.length === 0 ? (
            <Empty text="Nothing pawned." />
          ) : (
            <ul className="space-y-2">
              {pawn.slice(0, 4).map((p) => {
                const days = p.deadline ? differenceInCalendarDays(parseISO(p.deadline), now) : null;
                const tone = days === null ? "muted" : days < 0 ? "danger" : days <= 1 ? "danger" : days <= 7 ? "warn" : "muted";
                const label = days === null ? "—" : days < 0 ? `${-days}d overdue` : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days}d`;
                return (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate flex-1">{p.item}</span>
                    <span className={`text-xs rounded-full px-2 py-0.5 ${
                      tone === "danger" ? "bg-destructive/15 text-destructive" :
                      tone === "warn" ? "bg-primary/15 text-primary" :
                      "bg-muted text-muted-foreground"
                    }`}>{label}</span>
                    <span className="font-serif w-12 text-right">${Number(p.amount).toFixed(0)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Expenses */}
        <Card title="Expenses this month" icon={<Receipt className="h-4 w-4" />} href="/expenses">
          <div className="flex items-baseline justify-between mb-3">
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Still due</div>
            <div className="font-serif text-3xl text-primary">{fmt(expenseTotal)}</div>
          </div>
          <ul className="space-y-1.5 text-sm">
            {expenses.slice(0, 4).map((e) => (
              <li key={e.id} className="flex justify-between text-muted-foreground">
                <span>{e.name}</span>
                <span className="font-medium text-foreground">{fmt(Number(e.amount))}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Tasks today */}
        <Card title="Tasks for today" icon={<ListChecks className="h-4 w-4" />} href="/todo">
          {(() => {
            const dueToday = tasks.filter((t) => t.due_date && differenceInCalendarDays(parseISO(t.due_date), now) === 0);
            return dueToday.length === 0 ? (
            <Empty text="Nothing scheduled for today." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {dueToday.map((t) => (
                <li key={t.id} className="flex justify-between">
                  <span>{t.title}</span>
                  <span className="text-xs text-muted-foreground uppercase">{t.area}</span>
                </li>
              ))}
            </ul>
            );
          })()}
        </Card>
      </div>

      <Link
        to="/assistant"
        className="mt-8 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-5 py-4 paper hover:bg-primary/10 transition"
      >
        <Sparkles className="h-5 w-5 text-primary" />
        <div className="flex-1">
          <div className="font-serif text-lg">Ask the assistant</div>
          <div className="text-sm text-muted-foreground">Brain-dump, plan the day, or have it tidy up your lists.</div>
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
      </Link>
    </div>
  );
}

function Card({ title, icon, href, children }: { title: string; icon: React.ReactNode; href: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card/70 p-5 paper">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span className="text-primary">{icon}</span>{title}
        </div>
        <Link to={href} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          open <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      {children}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="text-sm italic text-muted-foreground">{text}</div>;
}