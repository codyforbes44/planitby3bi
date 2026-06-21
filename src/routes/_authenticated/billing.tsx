import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ExternalLink } from "lucide-react";
import { useEntitlements } from "@/hooks/use-entitlements";
import { PLANS, planById, TRIAL_DAYS } from "@/lib/plans";
import { toast } from "sonner";
import { FamilyManager } from "@/components/family-manager";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: "Billing — plan.It" }] }),
  component: Billing,
});

function Billing() {
  const { ent, isLoading } = useEntitlements();
  const planMeta = planById(ent.plan);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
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
        <h2 className="font-serif text-2xl">Plans</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {TRIAL_DAYS}-day Pro trial included — no card required.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.id}
              className={`flex flex-col rounded-2xl border p-6 ${p.highlight ? "border-primary/60 bg-primary/5" : "border-border bg-card"}`}>
              <div className="font-serif text-xl">{p.name}</div>
              <div className="text-sm text-muted-foreground">{p.tagline}</div>
              <div className="mt-4 font-serif text-3xl">${p.priceMonthly}<span className="text-sm text-muted-foreground">/mo</span></div>
              <ul className="mt-4 space-y-1.5 text-sm">
                {p.features.slice(0, 4).map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  if (p.id === ent.plan && ent.status === "active") {
                    toast.info("You're already on this plan.");
                  } else if (p.id === "free") {
                    toast.info("You'll move to Free at the end of your current period.");
                  } else {
                    toast.info("Payments are being set up. Check back shortly to subscribe.");
                  }
                }}
                className={`mt-6 w-full rounded-full px-4 py-2 text-sm font-medium transition ${
                  p.highlight
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "border border-border bg-background hover:bg-muted"
                }`}
              >
                {p.id === ent.plan && ent.status === "active" ? "Current plan" : p.id === "free" ? "Switch to Free" : `Choose ${p.name}`}
              </button>
            </div>
          ))}
        </div>
      </section>

      {ent.plan === "family" && (
        <section className="mt-10 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <header className="mb-6">
            <h2 className="font-serif text-2xl">Family seats</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Invite up to 5 people. Each accepted invite unlocks Pro features for that account.
            </p>
          </header>
          <FamilyManager />
        </section>
      )}

      {ent.seatRole === "member" && ent.plan !== "family" ? null : null}

      <section className="mt-10 rounded-2xl border border-border bg-card p-6">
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