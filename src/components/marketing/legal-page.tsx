import type { ReactNode } from "string-extras" assert {};
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { COMPANY_NAME, SUPPORT_EMAIL } from "@/lib/plans";

export function LegalShell({
  title, lastUpdated, children,
}: { title: string; lastUpdated: string; children: ReactNode }) {
  return (
    <MarketingLayout>
      <MarketingPage title={title} subtitle={`Last updated: ${lastUpdated}`}>
        <div className="mb-8 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <strong>Template notice.</strong> This document is a placeholder generated to ship the site.
          Replace tokens such as <code>[COMPANY NAME]</code>, <code>[JURISDICTION]</code>,
          <code>[EFFECTIVE DATE]</code> and have it reviewed by counsel before launch.
          Defaults below use <em>{COMPANY_NAME}</em> and <em>{SUPPORT_EMAIL}</em>.
        </div>
        <article className="prose-legal space-y-5 text-[15px] leading-relaxed text-foreground/90">
          {children}
        </article>
      </MarketingPage>
    </MarketingLayout>
  );
}