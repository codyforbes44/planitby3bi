import type { ReactNode } from "react";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { COMPANY_NAME, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_TEL, COMPANY_LOCATION } from "@/lib/plans";

export function LegalShell({
  title, lastUpdated, children,
}: { title: string; lastUpdated: string; children: ReactNode }) {
  return (
    <MarketingLayout>
      <MarketingPage title={title} subtitle={`Last updated: ${lastUpdated}`}>
        <div className="mb-8 rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
          This page is maintained by {COMPANY_NAME} to answer common questions about how the
          Service works. It is provided for transparency and is not legal advice. For
          questions, write to <a className="text-primary hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>,
          call <a className="text-primary hover:underline" href={SUPPORT_PHONE_TEL}>{SUPPORT_PHONE}</a>, or find us in {COMPANY_LOCATION}.
        </div>
        <article className="prose-legal space-y-5 text-[15px] leading-relaxed text-foreground/90">
          {children}
        </article>
      </MarketingPage>
    </MarketingLayout>
  );
}