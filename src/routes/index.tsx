import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarDays, ShoppingBasket, Star, Receipt, Coins, Sparkles, ListChecks,
  Check, ArrowRight, Quote,
} from "lucide-react";
import { MarketingLayout, MarketingHero } from "@/components/marketing/marketing-layout";
import { PricingTable } from "@/components/marketing/pricing-table";
import { APP_DESCRIPTION, APP_NAME, APP_TAGLINE, TRIAL_DAYS } from "@/lib/plans";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${APP_NAME} — ${APP_TAGLINE}` },
      { name: "description", content: APP_DESCRIPTION },
      { property: "og:title", content: `${APP_NAME} — ${APP_TAGLINE}` },
      { property: "og:description", content: APP_DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: `${APP_NAME} — ${APP_TAGLINE}` },
      { name: "twitter:description", content: APP_DESCRIPTION },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/" },
    ],
  }),
  component: Home,
});

const features = [
  { icon: ListChecks, title: "Today", body: "One calm screen with the few things that move the day." },
  { icon: CalendarDays, title: "Calendar", body: "Tasks, bills, and deadlines on a single timeline you can search." },
  { icon: ShoppingBasket, title: "Smart grocery", body: "Quick add with quantity, aisle, and running price total." },
  { icon: Star, title: "Priorities", body: "Rank what matters. Re-rank with a drag. Never lose the thread." },
  { icon: Receipt, title: "Expenses", body: "Bills, due dates, paid history. Plain and honest." },
  { icon: Coins, title: "Pawn tracker", body: "Track redeem deadlines so you never lose a thing." },
  { icon: Sparkles, title: "AI assistant", body: "Brain-dump and let it sort tasks into the right list." },
  { icon: Check, title: "Reminders", body: "Notify you the moment something needs doing." },
];

function Home() {
  return (
    <MarketingLayout>
      <MarketingHero
        eyebrow={`${TRIAL_DAYS}-day free trial`}
        title={<>Your calm operating <br className="hidden sm:block" />system for daily life.</>}
        subtitle="plan.It pulls your tasks, calendar, groceries, bills, and priorities into one beautifully simple place. So you can think clearly and move on."
      >
        <Link to="/auth" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90">
          Start your free trial <ArrowRight className="h-4 w-4" />
        </Link>
        <Link to="/features" className="inline-flex items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-medium hover:bg-muted">
          See how it works
        </Link>
      </MarketingHero>

      {/* App preview frame */}
      <section className="mx-auto -mt-8 max-w-5xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
          <div className="flex items-center gap-1.5 border-b border-border/60 bg-muted/50 px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-primary/40" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/60" />
            <span className="ml-3 text-xs text-muted-foreground">plan.It · Today</span>
          </div>
          <div className="grid gap-4 p-6 sm:grid-cols-3 sm:p-10">
            <PreviewCard title="Right now" tone="primary">
              <div className="font-serif text-lg">Pay storage ($60) before Friday</div>
              <div className="mt-2 text-xs text-muted-foreground">2 more suggestions</div>
            </PreviewCard>
            <PreviewCard title="Upcoming · 7 days">
              <PreviewRow label="EXPENSE" text="T-Mobile · $105" right="in 2d" />
              <PreviewRow label="HOUSE" text="Paint trim" right="in 3d" />
              <PreviewRow label="PRIORITY" text="Driving test" right="in 5d" />
            </PreviewCard>
            <PreviewCard title="Grocery">
              <PreviewRow label="🥬" text="Spinach · 2 bags" right="$6" />
              <PreviewRow label="🥩" text="Chicken thighs · 3 lb" right="$14" />
              <PreviewRow label="🍞" text="Sourdough" right="$5" />
            </PreviewCard>
          </div>
        </div>
      </section>

      {/* Features grid */}
      <section id="features" className="border-t border-border/50 bg-card/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="mb-12 max-w-2xl">
            <div className="text-xs uppercase tracking-[0.25em] text-primary">Everything in one place</div>
            <h2 className="mt-3 font-serif text-3xl sm:text-5xl">A whole personal OS — without the chaos.</h2>
            <p className="mt-4 text-muted-foreground">Eight calm modules that talk to each other so you don't have to.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-border bg-background p-6 transition hover:border-primary/40 hover:shadow-md">
                <f.icon className="h-6 w-6 text-primary" />
                <h3 className="mt-4 font-serif text-lg">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-10">
            <Link to="/features" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              Full feature tour <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Quote */}
      <section className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <Quote className="mx-auto h-8 w-8 text-primary/40" />
        <p className="mt-6 font-serif text-2xl leading-snug sm:text-3xl">
          "It quietly made my Sunday-night planning ritual obsolete. I just open plan.It and the day is already there."
        </p>
        <div className="mt-4 text-sm text-muted-foreground">Early access user</div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-border/50 bg-card/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="mb-12 max-w-2xl text-center mx-auto">
            <div className="text-xs uppercase tracking-[0.25em] text-primary">Pricing</div>
            <h2 className="mt-3 font-serif text-3xl sm:text-5xl">Simple plans. Real trial.</h2>
            <p className="mt-4 text-muted-foreground">Try Pro free for {TRIAL_DAYS} days — no card needed.</p>
          </div>
          <PricingTable />
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 py-24 text-center sm:px-6">
        <h2 className="font-serif text-3xl sm:text-5xl">Make room for what matters.</h2>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">Set up takes less than two minutes.</p>
        <Link to="/auth" className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90">
          Get started free <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </MarketingLayout>
  );
}

function PreviewCard({ title, tone, children }: { title: string; tone?: "primary"; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 ${tone === "primary" ? "border-primary/40 bg-primary/5" : "border-border bg-background"}`}>
      <div className={`text-[10px] uppercase tracking-widest ${tone === "primary" ? "text-primary" : "text-muted-foreground"}`}>{title}</div>
      <div className="mt-2 space-y-1.5 text-sm">{children}</div>
    </div>
  );
}

function PreviewRow({ label, text, right }: { label: string; text: string; right: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="truncate"><span className="mr-2 text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>{text}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{right}</span>
    </div>
  );
}