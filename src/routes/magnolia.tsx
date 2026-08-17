import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Check, Loader2 } from "lucide-react";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { PlanComparison } from "@/components/marketing/plan-comparison";
import { pageMeta } from "@/lib/seo";
import { supabase } from "@/integrations/supabase/client";
import { redeemPartnerCode, PARTNER_CODE } from "@/lib/partner.functions";
import magnoliaLogo from "@/assets/magnolia-maids.webp.asset.json";

export const Route = createFileRoute("/magnolia")({
  head: () =>
    pageMeta({
      title: "Magnolia Maids clients — free Family plan | plan.It",
      description:
        "Magnolia Maids clients get a complimentary plan.It Family plan. Redeem your partnership code and organize tasks, bills, appointments, and documents in one calm place.",
      path: "/magnolia",
    }),
  component: MagnoliaPartner,
});

const perks = [
  "Up to 5 seats for the whole household",
  "Appointments that sync with Google Calendar",
  "Bills that roll themselves forward",
  "Documents read and summarized for you",
  "An assistant on voice, chat, Slack and email",
  "A PIN-protected vault for sensitive notes",
];

function MagnoliaPartner() {
  const redeem = useServerFn(redeemPartnerCode);
  const [code, setCode] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSignedIn(!!data.session);
    });
    return () => {
      active = false;
    };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await redeem({ data: { code } });
      setResult({ ok: res.ok, message: res.message });
    } catch {
      setResult({ ok: false, message: "Something went wrong redeeming that code. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <MarketingLayout>
      <MarketingPage
        title="Welcome, Magnolia Maids clients."
        subtitle="A clean home deserves a clear head. As part of our new partnership, Magnolia Maids clients get a complimentary plan.It Family plan."
      >
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
          <img
            src={magnoliaLogo.url}
            alt="Magnolia Maids logo"
            className="h-24 w-24 shrink-0 object-contain"
            loading="lazy"
          />
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-primary">Partnership</div>
            <h2 className="mt-1 font-serif text-2xl">Magnolia Maids × plan.It</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Magnolia Maids keeps your home spotless. plan.It keeps the rest of it — tasks, bills,
              appointments, groceries and documents — in one calm place for the whole household.
            </p>
            <a
              href="https://magnoliamaids.pro"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-sm text-primary hover:underline"
            >
              magnoliamaids.pro
            </a>
          </div>
        </div>

        <div className="mt-10 rounded-2xl border border-primary/30 bg-primary/5 p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="font-serif text-2xl">Redeem your code</h2>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter the code from your Magnolia Maids welcome note to activate a complimentary Family
            plan on your plan.It account.
          </p>

          {signedIn === false ? (
            <div className="mt-5 space-y-3">
              <p className="text-sm">
                Create your free account (or sign in) first, then come back to this page to redeem.
              </p>
              <Link
                to="/auth"
                className="inline-flex rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
              >
                Create account / sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
              <label className="sr-only" htmlFor="partner-code">Redemption code</label>
              <input
                id="partner-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={PARTNER_CODE}
                autoComplete="off"
                className="flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm tracking-wide outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={busy || code.trim().length < 3 || signedIn === null}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Redeem code
              </button>
            </form>
          )}

          {result && (
            <div
              role="status"
              className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                result.ok
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-destructive/40 bg-destructive/10 text-foreground"
              }`}
            >
              {result.message}
              {result.ok && (
                <Link to="/today" className="ml-2 font-medium text-primary hover:underline">
                  Go to your dashboard
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="mt-12">
          <h2 className="font-serif text-2xl sm:text-3xl">What's included</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {perks.map((p) => (
              <li key={p} className="flex items-start gap-2 rounded-xl border border-border bg-card p-4 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-12">
          <h2 className="font-serif text-2xl sm:text-3xl">Family plan, side by side</h2>
          <div className="mt-6">
            <PlanComparison highlight="family" />
          </div>
        </div>

        <div className="mt-12 text-center text-sm text-muted-foreground">
          Trouble redeeming? <Link to="/contact" className="text-primary hover:underline">Contact us</Link> and
          mention Magnolia Maids.
        </div>
      </MarketingPage>
    </MarketingLayout>
  );
}
