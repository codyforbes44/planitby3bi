import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";

export const Route = createFileRoute("/legal/refund")({
  head: () => ({
    meta: [
      { title: "Refund Policy — plan.It" },
      { name: "description", content: "When and how refunds work at plan.It." },
      { property: "og:title", content: "Refund Policy — plan.It" },
      { property: "og:description", content: "When and how refunds work at plan.It." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Refund,
});

function Refund() {
  return (
    <LegalShell title="Refund Policy" lastUpdated="[EFFECTIVE DATE]">
      <h2>The 14-day trial</h2>
      <p>Every paid plan starts with a 14-day free trial. No card is charged during the trial. If you don't subscribe, your account moves to the Free plan automatically — there is nothing to refund.</p>
      <h2>Monthly and annual subscriptions</h2>
      <p>Charges are generally non-refundable, and we do not pro-rate partial months. You can cancel at any time from your Billing page; access continues to the end of your current period.</p>
      <h2>Goodwill refunds</h2>
      <p>If the Service was substantially unavailable, double-charged, or you cancelled but were charged anyway, email [SUPPORT EMAIL] within 30 days of the charge and we will refund or credit the affected amount.</p>
      <h2>Statutory rights</h2>
      <p>Nothing in this policy limits any rights you have under applicable consumer-protection laws (for example, the 14-day right of withdrawal for consumers in the EU/EEA, where applicable).</p>
      <h2>Contact</h2>
      <p>Billing questions: [SUPPORT EMAIL].</p>
    </LegalShell>
  );
}