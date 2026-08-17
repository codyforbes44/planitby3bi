import { createFileRoute, Link } from "@tanstack/react-router";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { PricingTable } from "@/components/marketing/pricing-table";
import { PlanComparison } from "@/components/marketing/plan-comparison";
import { FAQS } from "@/lib/marketing-content";
import { TRIAL_DAYS } from "@/lib/plans";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/pricing")({
  head: () => {
    const meta = pageMeta({
      title: "Pricing — plan.It",
      description: `Simple plans for the full plan.It personal OS and its voice, Slack, email, and chat assistant. Try Pro free for ${TRIAL_DAYS} days — no credit card required.`,
      path: "/pricing",
    });
    return {
      ...meta,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQS.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          }),
        },
      ],
    };
  },
  component: Pricing,
});

function Pricing() {
  return (
    <MarketingLayout>
      <MarketingPage
        title="Pricing that respects your time."
        subtitle={`Start with a real ${TRIAL_DAYS}-day Pro trial — assistant channels included. Pay only if it helps.`}
      >
        <PricingTable />

        <div className="mt-16 sm:mt-20">
          <h2 className="font-serif text-2xl sm:text-3xl">Compare every feature</h2>
          <p className="mt-1 text-sm text-muted-foreground">See exactly what's in each plan, side by side.</p>
          <div className="mt-6">
            <PlanComparison highlight="pro" />
          </div>
        </div>

        <div className="mt-16 sm:mt-20">
          <h2 className="font-serif text-2xl sm:text-3xl">Common questions</h2>
          <div className="mt-6 divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
            {FAQS.map((f) => (
              <details key={f.q} className="group px-4 py-4 sm:px-5">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-sm font-medium">
                  {f.q}
                  <span className="mt-0.5 shrink-0 text-muted-foreground transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="mt-12 text-center text-sm text-muted-foreground">
          Questions? <Link to="/contact" className="text-primary hover:underline">Get in touch</Link>.
        </div>
      </MarketingPage>
    </MarketingLayout>
  );
}
