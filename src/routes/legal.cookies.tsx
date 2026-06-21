import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";

export const Route = createFileRoute("/legal/cookies")({
  head: () => ({
    meta: [
      { title: "Cookies Policy — plan.It" },
      { name: "description", content: "How plan.It uses cookies and local storage." },
      { property: "og:title", content: "Cookies Policy — plan.It" },
      { property: "og:description", content: "How plan.It uses cookies and local storage." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Cookies,
});

function Cookies() {
  return (
    <LegalShell title="Cookies Policy" lastUpdated="[EFFECTIVE DATE]">
      <h2>What we use</h2>
      <ul>
        <li><strong>Essential storage</strong> — keeps you signed in and remembers UI preferences. Cannot be disabled while using the app.</li>
        <li><strong>Analytics</strong> — anonymous usage data so we can improve the product. Opt-out at any time via "Manage cookies" in the footer.</li>
      </ul>
      <h2>Third parties</h2>
      <p>Our payment processor and authentication providers may set their own cookies during checkout or sign-in flows. See their privacy policies for details.</p>
      <h2>Managing cookies</h2>
      <p>Most browsers let you block or delete cookies. Doing so may break authentication and personalization features.</p>
      <h2>Contact</h2>
      <p>Questions: [SUPPORT EMAIL].</p>
    </LegalShell>
  );
}