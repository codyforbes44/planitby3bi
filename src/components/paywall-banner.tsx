import { Link } from "@tanstack/react-router";
import { Sparkles, Clock } from "lucide-react";
import { useEntitlements } from "@/hooks/use-entitlements";

export function TrialBanner() {
  const { ent } = useEntitlements();
  if (ent.plan === "pro" || ent.plan === "family") {
    if (ent.status === "active") return null;
  }
  if (ent.isTrialing) {
    return (
      <div className="flex items-center gap-2 border-b border-primary/30 bg-primary/5 px-4 py-2 text-xs">
        <Clock className="h-3.5 w-3.5 text-primary" />
        <span className="flex-1 truncate">
          {ent.trialDaysLeft} {ent.trialDaysLeft === 1 ? "day" : "days"} left in your free Pro trial.
        </span>
        <Link to="/billing" className="font-medium text-primary hover:underline">See plans</Link>
      </div>
    );
  }
  if (!ent.isPremium) {
    return (
      <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs">
        <Sparkles className="h-3.5 w-3.5 text-amber-600" />
        <span className="flex-1 truncate">Your trial has ended — read-only access. Upgrade to keep going.</span>
        <Link to="/billing" className="font-medium text-primary hover:underline">Upgrade</Link>
      </div>
    );
  }
  return null;
}

export function FeatureLock({ feature, blurb }: { feature: string; blurb: string }) {
  return (
    <div className="mx-auto my-10 max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-8 text-center">
      <Sparkles className="mx-auto h-6 w-6 text-primary" />
      <h2 className="mt-3 font-serif text-2xl">{feature} is a Pro feature</h2>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>
      <Link to="/billing" className="mt-5 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground">
        See plans
      </Link>
    </div>
  );
}