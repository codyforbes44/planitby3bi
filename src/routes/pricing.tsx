import { createFileRoute, Link } from "@tanstack/react-router";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { PricingTable } from "@/components/marketing/pricing-table";
import { PlanComparison } from "@/components/marketing/plan-comparison";
import { TRIAL_DAYS } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — plan.It" },
      { name: "description", content: `Simple plans. Try Pro free for ${TRIAL_DAYS} days. No credit card required.` },
      { property: "og:title", content: "Pricing — plan.It" },
      { property: "og:description", content: `Simple plans. Try Pro free for ${TRIAL_DAYS} days. No credit card required.` },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/pricing" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/pricing" },
    ],
  }),
  component: Pricing,
});

const faqs = [
  { q: "Do you take a credit card to start?", a: "No. Your 14-day trial starts the moment you create an account. Add a card only when you want to keep going." },
  { q: "Can I cancel anytime?", a: "Yes. Cancel in one click from your Billing page. You keep access until the period ends." },
  { q: "What happens after my trial ends?", a: "Your account moves to the Free plan — read-only for premium features, your data stays intact, and you can upgrade whenever." },
  { q: "Family plan — how do seats work?", a: "The Family plan includes up to 5 seats. The owner invites by email; members get their own account that shares the family categories and grocery list." },
  { q: "Do you offer refunds?", a: "If something goes wrong in your first 14 days post-trial, email us and we'll make it right. See our Refund Policy for full details." },
];

function Pricing() {
  return (
    <MarketingLayout>
      <MarketingPage
        title="Pricing that respects your time."
        subtitle={`Start with a real ${TRIAL_DAYS}-day Pro trial. Pay only if it helps.`}
      >
        <PricingTable />

        <div className="mt-20">
          <h2 className="font-serif text-2xl">Compare every feature</h2>
          <p className="mt-1 text-sm text-muted-foreground">See exactly what's in each plan, side by side.</p>
          <div className="mt-6">
            <PlanComparison highlight="pro" />
          </div>
        </div>

        <div className="mt-20">
          <h2 className="font-serif text-2xl">Common questions</h2>
          <div className="mt-6 divide-y divide-border/60 rounded-2xl border border-border bg-card">
            {faqs.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
                  {f.q}
                  <span className="ml-4 text-muted-foreground transition group-open:rotate-45">+</span>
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