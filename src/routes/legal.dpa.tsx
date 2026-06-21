import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "@/components/marketing/legal-page";

export const Route = createFileRoute("/legal/dpa")({
  head: () => ({
    meta: [
      { title: "Data Processing Addendum — plan.It" },
      { name: "description", content: "DPA for plan.It customers with GDPR obligations." },
      { property: "og:title", content: "Data Processing Addendum — plan.It" },
      { property: "og:description", content: "DPA for plan.It customers with GDPR obligations." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: DPA,
});

function DPA() {
  return (
    <LegalShell title="Data Processing Addendum" lastUpdated="[EFFECTIVE DATE]">
      <p>This DPA supplements the Terms of Service between you ("Customer", data controller) and [COMPANY NAME] ("Processor") when Customer's use of plan.It involves the processing of personal data subject to the GDPR or analogous laws.</p>
      <h2>1. Subject matter</h2>
      <p>Processor will process personal data only on Customer's documented instructions, as needed to provide the Service.</p>
      <h2>2. Roles</h2>
      <p>Customer is the controller; Processor is the processor. Where Processor engages subprocessors, it acts as controller solely in connection with selecting and overseeing those subprocessors.</p>
      <h2>3. Subprocessors</h2>
      <p>Customer authorizes Processor to engage the subprocessors listed in our Privacy Policy. Processor will notify Customer of additions and allow reasonable objection.</p>
      <h2>4. Security</h2>
      <p>Processor implements appropriate technical and organizational measures, including encryption in transit, encrypted backups, least-privilege access controls, and routine vulnerability monitoring.</p>
      <h2>5. International transfers</h2>
      <p>Where personal data is transferred outside the EEA/UK, the parties incorporate the EU Standard Contractual Clauses (Module 2: Controller-to-Processor) by reference, with [JURISDICTION] as the supervisory authority where applicable.</p>
      <h2>6. Sub-processor flow-down</h2>
      <p>Processor will impose data-protection obligations on subprocessors no less protective than those in this DPA.</p>
      <h2>7. Data-subject requests</h2>
      <p>Processor will assist Customer in responding to data-subject requests within the time frames required by law.</p>
      <h2>8. Incident notification</h2>
      <p>Processor will notify Customer without undue delay (and where feasible within 72 hours) after becoming aware of a personal-data breach affecting Customer data.</p>
      <h2>9. Return or deletion</h2>
      <p>On termination of the Service, Processor will, at Customer's choice, delete or return all personal data, except where retention is required by law.</p>
      <h2>10. Contact</h2>
      <p>For DPA execution or questions, email [SUPPORT EMAIL].</p>
    </LegalShell>
  );
}