import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";
import { COMPANY_NAME, SUPPORT_EMAIL, JURISDICTION, EFFECTIVE_DATE } from "@/lib/plans";

export const Route = createFileRoute("/legal/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — plan.It" },
      { name: "description", content: "The agreement between you and plan.It." },
      { property: "og:title", content: "Terms of Service — plan.It" },
      { property: "og:description", content: "The agreement between you and plan.It." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/legal/terms" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/legal/terms" },
    ],
  }),
  component: Terms,
});

function Terms() {
  return (
    <LegalShell title="Terms of Service" lastUpdated={EFFECTIVE_DATE}>
      <h2>1. Acceptance</h2>
      <p>
        By creating an account or using {COMPANY_NAME} (the "Service"), operated by {COMPANY_NAME}
        ("we", "us", "our"), you agree to these Terms. If you do not agree, do not use the Service.
      </p>

      <h2>2. Eligibility and accounts</h2>
      <p>
        You must be at least 13 years old (or the age of digital consent in your jurisdiction) to use
        the Service. You are responsible for keeping your credentials secure and for all activity
        under your account. Tell us at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> if you
        suspect unauthorized use.
      </p>

      <h2>3. Plans, trials, and billing</h2>
      <p>
        {COMPANY_NAME} offers a Free plan and paid plans (Pro and Family). New accounts include a
        14-day free trial of Pro features; we do not charge a card during the trial. Paid
        subscriptions are billed in advance on a monthly or annual cycle and renew automatically at
        the then-current price until cancelled. You can cancel at any time from your Billing page;
        cancellation takes effect at the end of the current billing period and you keep access
        until then.
      </p>

      <h2>4. Family seats</h2>
      <p>
        The Family plan allows the account owner to invite up to five (5) people. Each invited seat
        receives its own account with premium entitlements while the owner's Family plan is active.
        The owner is responsible for who they invite and may revoke a seat at any time, which ends
        that seat's premium access.
      </p>

      <h2>5. Refunds</h2>
      <p>
        Charges are non-refundable except as described in our Refund Policy or as required by law.
      </p>

      <h2>6. Your content</h2>
      <p>
        You retain ownership of the tasks, lists, notes, and other content you put into the Service
        ("Your Content"). You grant {COMPANY_NAME} a worldwide, non-exclusive, royalty-free license
        to host, store, transmit, and display Your Content solely as needed to provide the Service
        to you. You can export or delete Your Content at any time from inside the app.
      </p>

      <h2>7. AI assistant</h2>
      <p>
        Some features (for example, brain-dump and the assistant) send your prompts and selected
        content to a third-party AI provider to generate suggestions. Output may be inaccurate; do
        not rely on it for legal, medical, financial, or other professional decisions. We do not
        train foundation models on Your Content.
      </p>

      <h2>8. Acceptable use</h2>
      <p>
        You agree to follow our <a href="/legal/acceptable-use">Acceptable Use Policy</a>. We may
        suspend or terminate accounts that violate it.
      </p>

      <h2>9. Intellectual property</h2>
      <p>
        The Service — including its software, design, and branding — is owned by {COMPANY_NAME} and
        protected by intellectual-property laws. These Terms do not grant you any right in our marks
        or software beyond the right to use the Service as offered.
      </p>

      <h2>10. Termination</h2>
      <p>
        You may close your account at any time. We may suspend or terminate the Service, or your
        access to it, if you breach these Terms, if continued provision is impractical, or as
        required by law. On termination, the license you grant us continues only as needed to remove
        Your Content from production systems within the timeframes described in our Privacy Policy.
      </p>

      <h2>11. Disclaimers</h2>
      <p>
        The Service is provided "as is" and "as available", without warranties of any kind, whether
        express, implied, or statutory, including merchantability, fitness for a particular purpose,
        and non-infringement. We do not warrant that the Service will be uninterrupted, secure, or
        error-free.
      </p>

      <h2>12. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, {COMPANY_NAME} will not be liable for any indirect,
        incidental, special, consequential, or punitive damages, or any loss of profits, revenue,
        data, or goodwill, arising out of or related to your use of the Service. Our aggregate
        liability for any claim will not exceed the greater of (a) the amount you paid us in the
        twelve (12) months preceding the event giving rise to the claim, or (b) US$50.
      </p>

      <h2>13. Indemnity</h2>
      <p>
        You agree to defend and indemnify {COMPANY_NAME} from claims arising out of Your Content or
        your misuse of the Service, except to the extent caused by our breach of these Terms.
      </p>

      <h2>14. Governing law and disputes</h2>
      <p>
        These Terms are governed by the laws of {JURISDICTION}, without regard to its conflict-of-laws
        rules. Disputes will be resolved in the state or federal courts located in {JURISDICTION}, and
        you consent to personal jurisdiction there. Nothing in this section limits any
        non-waivable consumer rights you have in your country of residence.
      </p>

      <h2>15. Changes</h2>
      <p>
        We may update these Terms. If a change is material, we will give reasonable notice (for
        example, an in-app banner or email). Continued use after the change takes effect means you
        accept the updated Terms.
      </p>

      <h2>16. Contact</h2>
      <p>
        Questions? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalShell>
  );
}
