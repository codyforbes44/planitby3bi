import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useEntitlements } from "@/hooks/use-entitlements";
import {
  PLANS,
  planById,
  TRIAL_DAYS,
  monthlyEquivalent,
  type BillingCycle,
  type PlanId,
} from "@/lib/plans";
import { toast } from "sonner";
import { FamilyManager } from "@/components/family-manager";
import { PlanComparison } from "@/components/marketing/plan-comparison";

const billingSearch = z.object({
  plan: z.enum(["free", "pro", "family"]).optional(),
  cycle: z.enum(["monthly", "yearly"]).optional(),
});

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: "Billing — plan.It" }] }),
  validateSearch: billingSearch,
  component: Billing,
});

function Billing() {
  const { ent, isLoading } = useEntitlements();
  const search = Route.useSearch();
  const planMeta = planById(ent.plan);

  const [cycle, setCycle] = useState<BillingCycle>(search.cycle ?? "yearly");
  const [selected, setSelected] = useState<PlanId>(search.plan ?? (ent.plan === "free" ? "pro" : ent.plan));

  // Keep state in sync when search params change (e.g. arriving from /pricing)
  useEffect(() => {
    if (search.cycle) setCycle(search.cycle);
    if (search.plan) setSelected(search.plan);
  }, [search.cycle, search.plan]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
      <header className="mb-8">
        <h1 className="font-serif text-3xl sm:text-4xl">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your plan, trial, and payment method.</p>
      </header>

      <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Current plan</div>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
          <div className="font-serif text-3xl">{planMeta.name}</div>
          <StatusBadge status={ent.status} />
        </div>
        {isLoading ? null : ent.isTrialing ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Your free Pro trial ends in <strong>{ent.trialDaysLeft} {ent.trialDaysLeft === 1 ? "day" : "days"}</strong>.
            Pick a plan to keep premium features.
          </p>
        ) : ent.isPremium ? (
          <p className="mt-3 text-sm text-muted-foreground">You have full access to plan.It.</p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">You're on the Free plan. Upgrade for the full experience.</p>
        )}
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl">Choose a plan</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {TRIAL_DAYS}-day Pro trial included — no card required.
            </p>
          </div>
          <CycleToggle cycle={cycle} setCycle={setCycle} />
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = p.id === ent.plan && (ent.status === "active" || ent.status === "trialing");
            const isSelected = p.id === selected;
            const mEq = monthlyEquivalent(p, cycle);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p.id)}
                aria-pressed={isSelected}
                className={`relative flex flex-col rounded-2xl border p-6 text-left transition ${
                  isSelected
                    ? "border-primary ring-2 ring-primary/40 bg-primary/5"
                    : p.highlight
                    ? "border-primary/40 bg-card hover:bg-primary/5"
                    : "border-border bg-card hover:bg-muted/40"
                }`}
              >
                {p.highlight && !isSelected && (
                  <span className="absolute -top-2.5 right-4 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium uppercase tracking-widest text-primary-foreground">
                    Popular
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute -top-2.5 left-4 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
                    Current
                  </span>
                )}
                <div className="font-serif text-xl">{p.name}</div>
                <div className="text-sm text-muted-foreground">{p.tagline}</div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-serif text-3xl">${mEq.toFixed(0)}</span>
                  <span className="text-sm text-muted-foreground">/mo</span>
                </div>
                <div className="h-5 text-xs text-muted-foreground">
                  {p.priceMonthly > 0 && cycle === "yearly" && `Billed $${p.priceYearly}/yr`}
                  {p.priceMonthly > 0 && cycle === "monthly" && `Billed monthly`}
                </div>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {p.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        <CheckoutBar
          selected={selected}
          cycle={cycle}
          currentPlan={ent.plan}
          currentStatus={ent.status}
        />
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-2xl">Full comparison</h2>
        <p className="mt-1 text-sm text-muted-foreground">Side by side, every feature.</p>
        <div className="mt-6">
          <PlanComparison highlight={selected} />
        </div>
      </section>

      {ent.plan === "family" && (
        <section className="mt-12 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <header className="mb-6">
            <h2 className="font-serif text-2xl">Family seats</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Invite up to 5 people. Each accepted invite unlocks Pro features for that account.
            </p>
          </header>
          <FamilyManager />
        </section>
      )}

      <section className="mt-12 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-serif text-xl">Need help?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Visit our <Link to="/legal/refund" className="text-primary hover:underline">Refund Policy</Link> or
          <Link to="/contact" className="ml-1 text-primary hover:underline">contact us</Link>.
        </p>
        <button
          type="button"
          onClick={() => toast.info("Billing portal will open once payments are connected.")}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm hover:bg-muted"
        >
          Manage billing <ExternalLink className="h-3.5 w-3.5" />
        </button>
      </section>
    </div>
  );
}

function CycleToggle({ cycle, setCycle }: { cycle: BillingCycle; setCycle: (c: BillingCycle) => void }) {
  return (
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
  );
}

function CheckoutBar({
  selected, cycle, currentPlan, currentStatus,
}: { selected: PlanId; cycle: BillingCycle; currentPlan: PlanId; currentStatus: string }) {
  const p = planById(selected);
  const total = cycle === "yearly" ? p.priceYearly : p.priceMonthly;
  const isCurrent = selected === currentPlan && (currentStatus === "active" || currentStatus === "trialing");

  const label =
    isCurrent ? "Current plan"
    : selected === "free" ? "Switch to Free"
    : `Continue with ${p.name} · $${total}/${cycle === "yearly" ? "yr" : "mo"}`;

  function onClick() {
    if (isCurrent) {
      toast.info("You're already on this plan.");
      return;
    }
    if (selected === "free") {
      toast.info("You'll move to Free at the end of your current period.");
      return;
    }
    toast.info("Payments are being set up. Check back shortly to subscribe.");
  }

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4">
      <div className="text-sm">
        <span className="text-muted-foreground">Selected:</span>{" "}
        <strong>{p.name}</strong>{" "}
        <span className="text-muted-foreground">
          · {cycle === "yearly" ? "billed yearly" : "billed monthly"}
        </span>
      </div>
      <button
        type="button"
        onClick={onClick}
        disabled={isCurrent}
        className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
      >
        {label}
      </button>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    trialing: "bg-primary/15 text-primary",
    active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    past_due: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    canceled: "bg-muted text-muted-foreground",
    expired: "bg-muted text-muted-foreground",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs uppercase tracking-widest ${map[status] ?? "bg-muted text-muted-foreground"}`}>
      {status}
    </span>
  );
}
