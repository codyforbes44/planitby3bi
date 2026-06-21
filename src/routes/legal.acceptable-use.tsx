import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";

export const Route = createFileRoute("/legal/acceptable-use")({
  head: () => ({
    meta: [
      { title: "Acceptable Use — plan.It" },
      { name: "description", content: "What you may not do with plan.It." },
      { property: "og:title", content: "Acceptable Use — plan.It" },
      { property: "og:description", content: "What you may not do with plan.It." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: AUP,
});

function AUP() {
  return (
    <LegalShell title="Acceptable Use Policy" lastUpdated="[EFFECTIVE DATE]">
      <p>You agree not to use plan.It to:</p>
      <ul>
        <li>Violate any law, regulation, or third-party right.</li>
        <li>Send unsolicited communication, spam, or phishing content.</li>
        <li>Store or transmit malware, viruses, or other harmful code.</li>
        <li>Attempt to interfere with, probe, or circumvent the Service's security.</li>
        <li>Reverse-engineer or scrape the Service except as expressly permitted.</li>
        <li>Generate excessive automated load (the Service is for human-scale personal use).</li>
        <li>Use the AI assistant features to produce harmful, illegal, or deceptive content.</li>
        <li>Resell or sublicense the Service.</li>
      </ul>
      <h2>Enforcement</h2>
      <p>Violations may result in suspension or termination, and where appropriate, legal action. Report abuse: [SUPPORT EMAIL].</p>
    </LegalShell>
  );
}