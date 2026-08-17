import { createFileRoute, Link } from "@tanstack/react-router";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/about")({
  head: () =>
    pageMeta({
      title: "About — plan.It",
      description: "plan.It is built to feel like a quiet shelf in a noisy life.",
      path: "/about",
    }),
  component: About,
});

function About() {
  return (
    <MarketingLayout>
      <MarketingPage
        title="A quiet shelf in a noisy life."
        subtitle="plan.It started as a personal antidote to a dozen scattered notes apps, calendar invites, and screenshots of grocery lists."
      >
        <div className="prose-style space-y-6 text-base text-foreground/90">
          <p>
            We believe the tools you use every day should feel like a well-kept room — calm,
            honest about what's there, and easy to live in. They shouldn't shout. They shouldn't
            beg for your attention. They shouldn't be the work.
          </p>
          <p>
            plan.It is built around four ideas: a single canvas for today, a calendar that
            actually reflects your life, lists that anticipate you, and gentle reminders for
            the things you've quietly decided matter.
          </p>
          <p>
            Since launch it has grown into a full personal OS — appointments that sync to Google
            Calendar, bills that roll themselves forward, documents that get read and summarized,
            a PIN-protected vault, and an assistant you can reach by voice, Slack, email, or chat.
            All of it shares one knowledge base, so the answer is the same wherever you ask.
          </p>
          <h2 className="font-serif text-2xl pt-6">What we don't do</h2>
          <ul className="space-y-2 list-disc pl-5">
            <li>Notifications that interrupt for no reason.</li>
            <li>Gamification, streaks, or guilt.</li>
            <li>Selling your data. Ever. (See <Link to="/legal/privacy" className="text-primary hover:underline">our privacy policy</Link>.)</li>
          </ul>
          <h2 className="font-serif text-2xl pt-6">How we build</h2>
          <p className="text-muted-foreground">
            plan.It is built and run by a very small team in the United States. Every record is
            scoped to your account at the database level, private vault items never leave the app
            or voice channels, and the assistant confirms with you before anything destructive —
            a delete, or a real phone call. We ship in the open; you can follow along on the{" "}
            <Link to="/changelog" className="text-primary hover:underline">changelog</Link>.
          </p>
        </div>

        <div className="mt-16 rounded-2xl border border-border bg-card p-8 text-center">
          <h3 className="font-serif text-2xl">Try it for a calmer week.</h3>
          <Link to="/auth" className="mt-5 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground">
            Start free trial
          </Link>
        </div>
      </MarketingPage>
    </MarketingLayout>
  );
}