import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { CHANNELS, MODULES, type Capability } from "@/lib/marketing-content";
import { TRIAL_DAYS } from "@/lib/plans";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/features")({
  head: () =>
    pageMeta({
      title: "Features — plan.It",
      description:
        "A full tour of plan.It: Today, calendar, appointments with Google sync, expenses, documents with AI digests, grocery, priorities, vault, reports — plus a voice, Slack, email, and chat assistant.",
      path: "/features",
    }),
  component: Features,
});

function CapabilityBlock({ c }: { c: Capability }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_2fr] sm:items-start sm:gap-8">
      <div>
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <c.icon className="h-5 w-5" />
        </div>
        <h3 className="mt-3 font-serif text-2xl">{c.title}</h3>
        {c.pro && (
          <span className="mt-2 inline-block rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[10px] uppercase tracking-widest text-primary">
            Pro
          </span>
        )}
      </div>
      <div>
        <p className="text-muted-foreground">{c.body}</p>
        <ul className="mt-4 space-y-1.5 text-sm">
          {c.bullets.map((b) => (
            <li key={b} className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Features() {
  return (
    <MarketingLayout>
      <MarketingPage
        title="Built for the small chaos of every day."
        subtitle="A dozen calm modules and one assistant you can reach four different ways. They talk to each other so you never repeat yourself."
      >
        <section aria-labelledby="channels">
          <h2 id="channels" className="font-serif text-2xl sm:text-3xl">The assistant</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Voice, Slack, email, and in-app chat run on one shared knowledge base and one tool catalog. Private vault
            items, admin tools, and real phone calls stay off Slack.
          </p>
          <div className="mt-8 space-y-10 sm:space-y-12">
            {CHANNELS.map((c) => (
              <CapabilityBlock key={c.title} c={c} />
            ))}
          </div>
        </section>

        <section aria-labelledby="modules" className="mt-16 border-t border-border/60 pt-12 sm:mt-20">
          <h2 id="modules" className="font-serif text-2xl sm:text-3xl">The modules</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Everything the assistant can read and write, and everything you can manage by hand.
          </p>
          <div className="mt-8 space-y-10 sm:space-y-12">
            {MODULES.map((m) => (
              <CapabilityBlock key={m.title} c={m} />
            ))}
          </div>
        </section>

        <div className="mt-16 rounded-2xl border border-primary/30 bg-primary/5 p-6 text-center sm:mt-20 sm:p-8">
          <h2 className="font-serif text-2xl">Try the full thing free for {TRIAL_DAYS} days.</h2>
          <p className="mt-2 text-sm text-muted-foreground">No credit card. Cancel anytime.</p>
          <div className="mt-5 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link to="/auth" className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground">
              Start free trial
            </Link>
            <Link to="/pricing" className="inline-flex items-center justify-center rounded-full border border-border px-6 py-2.5 text-sm font-medium hover:bg-muted">
              Compare plans
            </Link>
          </div>
        </div>
      </MarketingPage>
    </MarketingLayout>
  );
}
