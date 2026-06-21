import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";
import { COMPANY_NAME, SUPPORT_EMAIL, EFFECTIVE_DATE } from "@/lib/plans";

export const Route = createFileRoute("/legal/acceptable-use")({
  head: () => ({
    meta: [
      { title: "Acceptable Use — plan.It" },
      { name: "description", content: "What you may not do with plan.It." },
      { property: "og:title", content: "Acceptable Use — plan.It" },
      { property: "og:description", content: "What you may not do with plan.It." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/legal/acceptable-use" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/legal/acceptable-use" },
    ],
  }),
  component: AUP,
});

function AUP() {
  return (
    <LegalShell title="Acceptable Use Policy" lastUpdated={EFFECTIVE_DATE}>
      <p>
        {COMPANY_NAME} is built for personal and family productivity. To keep the Service safe and
        reliable for everyone, you agree not to:
      </p>
      <ul>
        <li>Violate any law, regulation, or third-party right.</li>
        <li>
          Send unsolicited communications, spam, phishing content, or harass other people through
          family invitations or shared lists.
        </li>
        <li>Store or transmit malware, viruses, or other harmful code.</li>
        <li>
          Probe, scan, or test the vulnerability of any system, or breach or circumvent any
          authentication, rate-limit, or security measure.
        </li>
        <li>Reverse-engineer or scrape the Service except as expressly permitted by law.</li>
        <li>
          Generate excessive automated load. The Service is designed for human-scale personal and
          family use; we may rate-limit or block traffic patterns that look automated.
        </li>
        <li>
          Use the AI assistant features to produce content that is illegal, deceptive, harmful,
          sexually explicit involving minors, or designed to facilitate violence or self-harm.
        </li>
        <li>Resell, sublicense, or white-label the Service without our written permission.</li>
        <li>Impersonate another person or misrepresent your affiliation with anyone.</li>
        <li>
          Use family seats to share a single account beyond the intended household — the Family
          plan is for up to five distinct people, not bypassing per-seat pricing.
        </li>
      </ul>

      <h2>Enforcement</h2>
      <p>
        Violations may result in temporary suspension, account termination, removal of offending
        content, refusal of service, or, where appropriate, referral to law enforcement.
      </p>

      <h2>Reporting abuse</h2>
      <p>
        If you see something that violates this policy, email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with details and we will look into it.
      </p>
    </LegalShell>
  );
}
