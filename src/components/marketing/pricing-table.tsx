import { Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { PLANS, monthlyEquivalent, TRIAL_DAYS, type BillingCycle } from "@/lib/plans";

export function PricingTable({ defaultCycle = "monthly" }: { defaultCycle?: BillingCycle }) {
  const [cycle, setCycle] = useState<BillingCycle>(defaultCycle);
  return (
    <div>
      <div className="mb-10 flex items-center justify-center">
        <div className="inline-flex rounded-full border border-border bg-card p-1 text-sm">
          <button
            type="button"
            onClick={() => setCycle("monthly")}
            className={`rounded-full px-4 py-1.5 transition ${cycle === "monthly" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycle("yearly")}
            className={`rounded-full px-4 py-1.5 transition ${cycle === "yearly" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            Yearly <span className="ml-1 text-xs opacity-75">save 33%</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {PLANS.map((plan) => {
          const mEq = monthlyEquivalent(plan, cycle);
          return (
            <div
              key={plan.id}
              className={`relative flex flex-col rounded-2xl border p-6 sm:p-8 ${
                plan.highlight ? "border-primary/60 bg-primary/5 shadow-lg" : "border-border bg-card"
              }`}
            >
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-medium uppercase tracking-widest text-primary-foreground">
                  Most popular
                </div>
              )}
              <div className="font-serif text-2xl">{plan.name}</div>
              <div className="mt-1 text-sm text-muted-foreground">{plan.tagline}</div>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-serif text-5xl">${mEq.toFixed(0)}</span>
                <span className="text-sm text-muted-foreground">/mo</span>
              </div>
              <div className="mt-1 h-5 text-xs text-muted-foreground">
                {plan.priceMonthly > 0 && cycle === "yearly" && `Billed $${plan.priceYearly}/yr`}
                {plan.priceMonthly > 0 && cycle === "monthly" && `Billed monthly`}
              </div>
              <Link
                to="/billing"
                search={{ plan: plan.id, cycle }}
                className={`mt-6 inline-flex w-full items-center justify-center rounded-full px-5 py-2.5 text-sm font-medium transition ${
                  plan.highlight
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "border border-border bg-background text-foreground hover:bg-muted"
                }`}
              >
                {plan.cta}
              </Link>
              {plan.id !== "free" && (
                <div className="mt-2 text-center text-[11px] uppercase tracking-widest text-muted-foreground">
                  {TRIAL_DAYS}-day trial · no card required
                </div>
              )}
              <ul className="mt-6 space-y-2.5 text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
                {plan.notIncluded?.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-muted-foreground line-through">
                    <X className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}