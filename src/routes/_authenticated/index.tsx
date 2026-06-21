import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getTodaySummary } from "@/lib/data.functions";
import { differenceInCalendarDays, format, parseISO, isToday } from "date-fns";
import { Star, Coins, Receipt, ListChecks, ArrowRight, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({ meta: [{ title: "Today — Atelier" }] }),
  component: Today,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function Today() {
  const get = useServerFn(getTodaySummary);
  const { data } = useQuery({ queryKey: ["today"], queryFn: () => get({}) });

  const now = new Date();
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";

  const priorities = data?.priorities ?? [];
  const pawn = (data?.pawn ?? []).slice().sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  const expenses = data?.expenses ?? [];
  const tasks = data?.tasks ?? [];

  const expenseTotal = expenses.filter((e) => !e.paid).reduce((s, e) => s + Number(e.amount), 0);
  const pawnUrgent = pawn.filter((p) => p.deadline && differenceInCalendarDays(parseISO(p.deadline), now) <= 7);
  const dueToday = tasks.filter((t) => t.due_date && isToday(parseISO(t.due_date)));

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
            {expenses.filter((e) => !e.paid).slice(0, 4).map((e) => (
              <li key={e.id} className="flex justify-between text-muted-foreground">
                <span>{e.name}</span>
                <span className="font-medium text-foreground">{fmt(Number(e.amount))}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Tasks today */}
        <Card title="Tasks for today" icon={<ListChecks className="h-4 w-4" />} href="/todo">
          {dueToday.length === 0 ? (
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
          )}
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