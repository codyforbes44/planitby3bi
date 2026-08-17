import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Quote } from "lucide-react";
import { MarketingLayout, MarketingHero } from "@/components/marketing/marketing-layout";
import { PricingTable } from "@/components/marketing/pricing-table";
import { CHANNELS, MODULES, HOW_IT_WORKS, TRUST_POINTS } from "@/lib/marketing-content";
import { APP_DESCRIPTION, APP_NAME, APP_TAGLINE, TRIAL_DAYS } from "@/lib/plans";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const Route = createFileRoute("/")({
  head: () => {
    const meta = pageMeta({
      title: `${APP_NAME} — ${APP_TAGLINE}`,
      description: APP_DESCRIPTION,
      path: "/",
    });
    return {
      ...meta,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: APP_NAME,
            applicationCategory: "ProductivityApplication",
            operatingSystem: "Web, iOS, Android",
            url: SITE_URL,
            description: APP_DESCRIPTION,
            offers: {
              "@type": "Offer",
              price: "6.00",
              priceCurrency: "USD",
              description: `${TRIAL_DAYS}-day free Pro trial, no credit card required`,
            },
          }),
        },
      ],
    };
  },
  component: Home,
});

function Home() {
  return (
    <MarketingLayout>
      <MarketingHero
        backgroundImage="/hero-bg.jpg"
        eyebrow={`${TRIAL_DAYS}-day free trial · no card`}
        title={<>Your calm operating <br className="hidden sm:block" />system for daily life.</>}
        subtitle="Tasks, calendar, appointments, bills, documents, groceries, and priorities in one place — with an assistant you can talk to by voice, Slack, email, or chat that actually files things for you."
      >
        <Link
          to="/auth"
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 sm:w-auto"
        >
          Start your free trial <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/features"
          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-medium hover:bg-muted sm:w-auto"
        >
          See how it works
        </Link>
      </MarketingHero>

      {/* App preview frame */}
      <section className="mx-auto -mt-4 max-w-5xl px-4 pb-16 sm:-mt-8 sm:px-6 sm:pb-24">
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
          <div className="flex items-center gap-1.5 border-b border-border/60 bg-muted/50 px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-primary/40" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/60" />
            <span className="ml-3 truncate text-xs text-muted-foreground">plan.It · Today</span>
          </div>
          <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-10">
            <PreviewCard title="Right now" tone="primary">
              <div className="font-serif text-lg">Pay storage ($60) before Friday</div>
              <div className="mt-2 text-xs text-muted-foreground">2 more suggestions</div>
            </PreviewCard>
            <PreviewCard title="Upcoming · 7 days">
              <PreviewRow label="EXPENSE" text="T-Mobile · $105" right="in 2d" />
              <PreviewRow label="APPT" text="Dentist · 9:30a" right="in 3d" />
              <PreviewRow label="DOC" text="Lease notice read" right="new" />
            </PreviewCard>
            <PreviewCard title="Assistant">
              <PreviewRow label="SLACK" text="“find storage bills”" right="4 hits" />
              <PreviewRow label="VOICE" text="“add todo paint trim”" right="added" />
              <PreviewRow label="EMAIL" text="“add expense”" right="filed" />
            </PreviewCard>
          </div>
        </div>
      </section>

      {/* Assistant channels */}
      <section id="assistant" className="border-t border-border/50 bg-card/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-28">
          <div className="mb-10 max-w-2xl sm:mb-12">
            <div className="text-xs uppercase tracking-[0.25em] text-primary">One assistant, four ways to reach it</div>
            <h2 className="mt-3 font-serif text-3xl sm:text-5xl">Talk to it however you're already working.</h2>
            <p className="mt-4 text-muted-foreground">
              Voice, Slack, email, and in-app chat all share the same knowledge base and the same tool catalog — so the
              answer is the same no matter where you ask, and an action taken in one shows up everywhere.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-6">
            {CHANNELS.map((c) => (
              <article key={c.title} className="rounded-2xl border border-border bg-background p-5 sm:p-6">
                <c.icon className="h-6 w-6 text-primary" />
                <h3 className="mt-4 font-serif text-lg">{c.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{c.body}</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {c.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="text-muted-foreground">{b}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <h2 className="font-serif text-3xl sm:text-4xl">Three steps, then it runs itself.</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3 sm:gap-6">
          {HOW_IT_WORKS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                  {i + 1}
                </span>
                <s.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="mt-4 font-serif text-lg">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Modules grid */}
      <section id="features" className="border-t border-border/50 bg-card/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-28">
          <div className="mb-10 max-w-2xl sm:mb-12">
            <div className="text-xs uppercase tracking-[0.25em] text-primary">Everything in one place</div>
            <h2 className="mt-3 font-serif text-3xl sm:text-5xl">A whole personal OS — without the chaos.</h2>
            <p className="mt-4 text-muted-foreground">
              {MODULES.length} modules that talk to each other, so you never re-enter the same thing twice.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
            {MODULES.map((f) => (
              <article
                key={f.title}
                className="rounded-2xl border border-border bg-background p-5 transition hover:border-primary/40 hover:shadow-md sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <f.icon className="h-6 w-6 text-primary" />
                  {f.pro && (
                    <span className="rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[10px] uppercase tracking-widest text-primary">
                      Pro
                    </span>
                  )}
                </div>
                <h3 className="mt-4 font-serif text-lg">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
              </article>
            ))}
          </div>
          <div className="mt-10">
            <Link to="/features" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              Full feature tour <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <h2 className="font-serif text-3xl sm:text-4xl">Calm also means careful.</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-6">
          {TRUST_POINTS.map((t) => (
            <div key={t.title} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <h3 className="font-serif text-base">{t.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quote */}
      <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20">
        <Quote className="mx-auto h-8 w-8 text-primary/40" />
        <p className="mt-6 font-serif text-2xl leading-snug sm:text-3xl">
          "I Slack it one line on my commute and by the time I sit down the bill is filed, the reminder exists, and the
          calendar already knows."
        </p>
        <div className="mt-4 text-sm text-muted-foreground">Early access user</div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-border/50 bg-card/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-28">
          <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
            <div className="text-xs uppercase tracking-[0.25em] text-primary">Pricing</div>
            <h2 className="mt-3 font-serif text-3xl sm:text-5xl">Simple plans. Real trial.</h2>
            <p className="mt-4 text-muted-foreground">Try Pro free for {TRIAL_DAYS} days — no card needed.</p>
          </div>
          <PricingTable />
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-24">
        <h2 className="font-serif text-3xl sm:text-5xl">Make room for what matters.</h2>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">Set up takes less than two minutes.</p>
        <Link
          to="/auth"
          className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 sm:w-auto"
        >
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
