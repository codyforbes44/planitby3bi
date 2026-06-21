import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";
import { COMPANY_NAME, SUPPORT_EMAIL, EFFECTIVE_DATE } from "@/lib/plans";

export const Route = createFileRoute("/legal/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — plan.It" },
      { name: "description", content: "How plan.It handles your data." },
      { property: "og:title", content: "Privacy Policy — plan.It" },
      { property: "og:description", content: "How plan.It handles your data." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/legal/privacy" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/legal/privacy" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalShell title="Privacy Policy" lastUpdated={EFFECTIVE_DATE}>
      <h2>1. Who we are</h2>
      <p>
        {COMPANY_NAME} operates this Service. We act as the data controller for personal information
        processed through {COMPANY_NAME}. Contact us about privacy at{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>

      <h2>2. Data we collect</h2>
      <ul>
        <li>
          <strong>Account data:</strong> email address, a hashed password (if you do not use single
          sign-on), and authentication-provider identifiers (for example, Google).
        </li>
        <li>
          <strong>Your Content:</strong> the tasks, categories, calendar entries, grocery items,
          bills, priorities, and other text or numbers you put into the app.
        </li>
        <li>
          <strong>Usage and device data:</strong> IP address, browser and operating-system type,
          page-view and feature-use events, timestamps, and error reports.
        </li>
        <li>
          <strong>Billing data:</strong> billing name, country, last four digits of the card, and
          transaction history. Full card numbers are processed by our payment provider and never
          touch our servers.
        </li>
        <li>
          <strong>AI prompts:</strong> when you use brain-dump or the assistant, your prompt and any
          attached content are sent to our AI provider to generate a response.
        </li>
      </ul>

      <h2>3. How we use data</h2>
      <p>
        We process personal data to: provide the Service and the features you request; authenticate
        you and protect your account; send transactional and important account email; troubleshoot
        and improve the product; detect and prevent abuse; and comply with our legal obligations. We
        do not sell personal data and we do not use Your Content to train foundation AI models.
      </p>

      <h2>4. Legal bases (GDPR / UK GDPR)</h2>
      <p>
        Where the GDPR or UK GDPR applies, we rely on: performance of contract (to deliver the
        Service you signed up for), our legitimate interests (security, fraud prevention, product
        improvement), consent (for optional analytics or marketing), and legal obligation.
      </p>

      <h2>5. Subprocessors and integrations</h2>
      <p>
        We rely on a small number of vetted providers to run the Service. As of the date above:
      </p>
      <ul>
        <li>
          <strong>Lovable Cloud / Supabase</strong> — hosted database, authentication, and storage.
        </li>
        <li>
          <strong>Lovable AI Gateway</strong> — model routing for assistant and brain-dump features.
        </li>
        <li>
          <strong>Stripe</strong> — payment processing and subscription management (when payments
          are enabled).
        </li>
        <li>
          <strong>Google</strong> — optional single sign-on if you choose Google to sign in.
        </li>
      </ul>
      <p>
        Each provider only receives the data it needs to perform its function. We will update this
        list when subprocessors change materially.
      </p>

      <h2>6. Sharing</h2>
      <p>
        We share personal data only with the subprocessors above, when you direct us to (for
        example, by accepting a family invitation), when required by law or valid legal process, or
        to protect the rights, property, or safety of {COMPANY_NAME}, our users, or the public.
      </p>

      <h2>7. International transfers</h2>
      <p>
        Data may be processed in countries other than your own, including the United States. Where
        cross-border transfers require additional safeguards (for example, transfers from the EEA or
        UK to the US), we rely on Standard Contractual Clauses or equivalent measures.
      </p>

      <h2>8. Retention</h2>
      <p>
        We retain Your Content for as long as your account is active. When you delete content or
        your account, we remove it from production systems within 30 days and from encrypted backups
        within 90 days, except where applicable law requires longer retention (for example, tax
        records related to billing).
      </p>

      <h2>9. Your rights</h2>
      <p>
        Subject to the law that applies to you, you may request to access, correct, export, restrict,
        or delete your personal data, and to withdraw consent for processing that is based on
        consent. Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we will respond
        within the timeframes required by law. Residents of the EEA, UK, California, and similar
        jurisdictions also have the right to lodge a complaint with their supervisory authority.
      </p>

      <h2>10. Children</h2>
      <p>
        The Service is not directed at children under 13, and we do not knowingly collect personal
        data from them. If you believe a child has provided us data, contact us and we will delete it.
      </p>

      <h2>11. Security</h2>
      <p>
        We use commonly accepted safeguards including TLS for data in transit, encrypted storage and
        backups at our hosting provider, row-level access control so each account only reads its own
        data, and least-privilege internal access. No method of transmission or storage is perfectly
        secure.
      </p>

      <h2>12. Changes</h2>
      <p>
        If we make a material change to this policy, we will post the update here and, where
        appropriate, notify you by email or in-app.
      </p>

      <h2>13. Contact</h2>
      <p>
        Privacy questions or requests: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalShell>
  );
}
