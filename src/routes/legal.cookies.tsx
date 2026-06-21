import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";
import { SUPPORT_EMAIL, EFFECTIVE_DATE } from "@/lib/plans";

export const Route = createFileRoute("/legal/cookies")({
  head: () => ({
    meta: [
      { title: "Cookies Policy — plan.It" },
      { name: "description", content: "How plan.It uses cookies and local storage." },
      { property: "og:title", content: "Cookies Policy — plan.It" },
      { property: "og:description", content: "How plan.It uses cookies and local storage." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/legal/cookies" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/legal/cookies" },
    ],
  }),
  component: Cookies,
});

function Cookies() {
  return (
    <LegalShell title="Cookies Policy" lastUpdated={EFFECTIVE_DATE}>
      <p>
        plan.It uses a small number of cookies and similar browser storage (such as localStorage)
        to keep you signed in and to remember your preferences. We do not use cookies to build
        cross-site advertising profiles.
      </p>

      <h2>What we use</h2>
      <ul>
        <li>
          <strong>Essential storage.</strong> Keeps your session active, remembers UI preferences
          such as theme, and stores draft input so you don't lose work. The Service does not
          function without these.
        </li>
        <li>
          <strong>Product analytics (optional).</strong> Anonymous usage and error data we use to
          improve features and fix bugs. You can opt out at any time by writing to{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>; we will expose an in-app toggle
          when analytics are enabled.
        </li>
      </ul>

      <h2>Third parties</h2>
      <p>
        When you sign in with Google or visit our checkout flow, those providers (Google and Stripe)
        may set their own cookies on their domains. Their use of cookies is governed by their
        privacy and cookie policies.
      </p>

      <h2>Managing cookies</h2>
      <p>
        Most browsers let you block or delete cookies through their settings. Blocking essential
        cookies will break sign-in and many features of the Service.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalShell>
  );
}
