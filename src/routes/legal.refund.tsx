import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";
import { SUPPORT_EMAIL, EFFECTIVE_DATE } from "@/lib/plans";

export const Route = createFileRoute("/legal/refund")({
  head: () => ({
    meta: [
      { title: "Refund Policy — plan.It" },
      { name: "description", content: "When and how refunds work at plan.It." },
      { property: "og:title", content: "Refund Policy — plan.It" },
      { property: "og:description", content: "When and how refunds work at plan.It." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/legal/refund" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/legal/refund" },
    ],
  }),
  component: Refund,
});

function Refund() {
  return (
    <LegalShell title="Refund Policy" lastUpdated={EFFECTIVE_DATE}>
      <h2>The 14-day trial</h2>
      <p>
        Every new account starts with a 14-day free trial of Pro features. No card is charged
        during the trial. If you do not subscribe by the end of the trial, your account moves to
        the Free plan automatically — there is nothing to refund.
      </p>

      <h2>Monthly and annual subscriptions</h2>
      <p>
        Charges are non-refundable, and we do not pro-rate partial months. You can cancel at any
        time from your Billing page; access continues to the end of your current billing period
        and your subscription will not renew.
      </p>

      <h2>When we will refund</h2>
      <p>
        We will refund or credit a charge in these situations, no questions asked:
      </p>
      <ul>
        <li>You were charged twice for the same period.</li>
        <li>
          You cancelled before the renewal date but were still charged — write to us within 30 days
          of the charge.
        </li>
        <li>
          The Service was substantially unavailable for an extended period during the billing cycle.
        </li>
      </ul>

      <h2>Goodwill refunds</h2>
      <p>
        If something else went wrong, write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>{" "}
        within 30 days of the charge and we will work with you in good faith.
      </p>

      <h2>Statutory rights</h2>
      <p>
        Nothing in this policy limits any rights you have under applicable consumer-protection laws,
        including (where applicable) the 14-day right of withdrawal for consumers in the EEA and UK.
      </p>

      <h2>Contact</h2>
      <p>
        Billing questions: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalShell>
  );
}
