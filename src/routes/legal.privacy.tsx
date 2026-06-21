import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";

export const Route = createFileRoute("/legal/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — plan.It" },
      { name: "description", content: "How plan.It handles your data." },
      { property: "og:title", content: "Privacy Policy — plan.It" },
      { property: "og:description", content: "How plan.It handles your data." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalShell title="Privacy Policy" lastUpdated="[EFFECTIVE DATE]">
      <h2>1. Who we are</h2>
      <p>[COMPANY NAME] ("we", "us") operates plan.It. We are the data controller for personal information processed through the Service.</p>
      <h2>2. Data we collect</h2>
      <ul>
        <li><strong>Account data:</strong> email, hashed password (if not using SSO), authentication provider IDs.</li>
        <li><strong>Content:</strong> tasks, categories, calendar entries, grocery items, bills, priorities, and any text you enter.</li>
        <li><strong>Usage data:</strong> log data such as IP, device, browser, pages viewed, and timestamps.</li>
        <li><strong>Billing data:</strong> billing name, address, last-4 of card, transaction history. Card numbers are handled by our payment processor — we never store them.</li>
      </ul>
      <h2>3. How we use data</h2>
      <p>To provide and improve the Service, to authenticate you, to send transactional and important account email, to detect abuse, and to comply with law.</p>
      <h2>4. Legal bases (GDPR)</h2>
      <p>Performance of contract, our legitimate interests (security, product improvement), consent (for optional analytics or marketing), and legal obligation.</p>
      <h2>5. Subprocessors</h2>
      <p>We use vetted providers to operate the Service, including: Lovable Cloud (hosting, database), Stripe (payments), and an email-delivery provider for transactional email. A current list is available on request.</p>
      <h2>6. Sharing</h2>
      <p>We do not sell personal data. We share data only with our subprocessors, when required by law, or with your consent.</p>
      <h2>7. International transfers</h2>
      <p>Data may be processed in jurisdictions outside your country. Where required, we rely on Standard Contractual Clauses or equivalent safeguards.</p>
      <h2>8. Retention</h2>
      <p>We retain your content for as long as your account is active. After deletion, content is removed from production systems within 30 days and from backups within 90 days, except where retention is required by law.</p>
      <h2>9. Your rights</h2>
      <p>Subject to applicable law you may access, correct, export, or delete your data, restrict processing, or withdraw consent. Email [SUPPORT EMAIL] to make a request.</p>
      <h2>10. Children</h2>
      <p>The Service is not directed at children under 13. We do not knowingly collect data from children under 13.</p>
      <h2>11. Security</h2>
      <p>We use industry-standard safeguards including encryption in transit, encrypted backups, and least-privilege access. No system is perfectly secure.</p>
      <h2>12. Changes</h2>
      <p>We will post material changes here and may notify you by email.</p>
      <h2>13. Contact</h2>
      <p>Privacy questions: [SUPPORT EMAIL].</p>
    </LegalShell>
  );
}