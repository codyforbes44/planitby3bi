import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";

export const Route = createFileRoute("/legal/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — plan.It" },
      { name: "description", content: "The agreement between you and plan.It." },
      { property: "og:title", content: "Terms of Service — plan.It" },
      { property: "og:description", content: "The agreement between you and plan.It." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Terms,
});

function Terms() {
  return (
    <LegalShell title="Terms of Service" lastUpdated="[EFFECTIVE DATE]">
      <h2>1. Acceptance</h2>
      <p>By creating an account or using plan.It ("the Service"), provided by [COMPANY NAME] ("we", "us"), you agree to these Terms. If you do not agree, do not use the Service.</p>
      <h2>2. Accounts</h2>
      <p>You must be at least 13 (or the age of digital consent in your jurisdiction). You are responsible for your account credentials and all activity under your account. Notify us promptly of any unauthorized use.</p>
      <h2>3. Acceptable use</h2>
      <p>You agree not to misuse the Service, including but not limited to: interfering with its operation, reverse-engineering it, using it for illegal purposes, or violating our Acceptable Use Policy.</p>
      <h2>4. Subscriptions, trials, and billing</h2>
      <p>plan.It offers a free tier and paid subscriptions ("Pro", "Family"). New paid signups include a 14-day free trial. Subscriptions renew automatically at the end of each billing period at the then-current price unless cancelled. You may cancel anytime from your Billing page; access continues to the end of the current period.</p>
      <h2>5. Refunds</h2>
      <p>Charges are non-refundable except as described in our Refund Policy or as required by law.</p>
      <h2>6. Your content</h2>
      <p>You retain ownership of content you add to the Service. You grant us a limited license to host and process it solely to operate the Service. You can export or delete your content at any time.</p>
      <h2>7. Intellectual property</h2>
      <p>The Service, including software, design, and branding, is owned by [COMPANY NAME] and protected by intellectual-property laws.</p>
      <h2>8. Termination</h2>
      <p>We may suspend or terminate your account for violations of these Terms. You may close your account at any time.</p>
      <h2>9. Disclaimers</h2>
      <p>The Service is provided "as is" without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, and non-infringement.</p>
      <h2>10. Limitation of liability</h2>
      <p>To the maximum extent permitted by law, [COMPANY NAME] will not be liable for indirect, incidental, special, consequential, or punitive damages, or any loss of profits or revenue. Aggregate liability will not exceed the amount you paid us in the twelve months preceding the claim.</p>
      <h2>11. Governing law</h2>
      <p>These Terms are governed by the laws of [JURISDICTION], without regard to conflict-of-laws principles. Disputes will be resolved exclusively in the courts of [JURISDICTION].</p>
      <h2>12. Changes</h2>
      <p>We may update these Terms; material changes will be announced. Continued use after changes constitutes acceptance.</p>
      <h2>13. Contact</h2>
      <p>Questions? Email us at [SUPPORT EMAIL].</p>
    </LegalShell>
  );
}