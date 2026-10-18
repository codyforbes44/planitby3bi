import { Link } from "@tanstack/react-router";
import {
  APP_NAME, BRAND_NAME, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_TEL,
  SUPPORT_PHONE_SMS, PARENT_BRAND_NAME, PARENT_BRAND_URL, COMPANY_LOCATION,
} from "@/lib/plans";
import logoAsset from "@/assets/planit-logo.svg.asset.json";

const product = [
  { to: "/features" as const, label: "Features" },
  { to: "/pricing" as const, label: "Pricing" },
  { to: "/changelog" as const, label: "Changelog" },
  { to: "/guides/pomodoro-technique" as const, label: "Pomodoro guide" },
];
const company = [
  { to: "/about" as const, label: "About" },
  { to: "/contact" as const, label: "Contact" },
];
const legal = [
  { to: "/legal/terms" as const, label: "Terms of Service" },
  { to: "/legal/privacy" as const, label: "Privacy Policy" },
  { to: "/legal/cookies" as const, label: "Cookies Policy" },
  { to: "/legal/refund" as const, label: "Refund Policy" },
  { to: "/legal/acceptable-use" as const, label: "Acceptable Use" },
  { to: "/legal/dpa" as const, label: "Data Processing" },
];

export function MarketingFooter() {
  return (
    <footer className="border-t border-border/50 bg-card/30">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
          <Link to="/" className="flex items-center gap-2">
            <img src={logoAsset.url} alt="" width={32} height={32} className="h-8 w-8 shrink-0" />
            <span className="font-serif text-lg">{BRAND_NAME}</span>
          </Link>
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">
              A calm operating system for daily life. Tasks, calendar, groceries, bills — together at last.
            </p>
            <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="block hover:text-foreground">{SUPPORT_EMAIL}</a>
              <div>
                <a href={SUPPORT_PHONE_TEL} className="hover:text-foreground">Call {SUPPORT_PHONE}</a>
                <span className="mx-2 text-border">·</span>
                <a href={SUPPORT_PHONE_SMS} className="hover:text-foreground">Text us</a>
              </div>
              <div>{COMPANY_LOCATION} — serving Bryan County & the Texoma region</div>
              <a href={PARENT_BRAND_URL} target="_blank" rel="noopener noreferrer" className="inline-block hover:text-foreground">
                Part of {PARENT_BRAND_NAME} →
              </a>
            </div>
          </div>
          <FooterCol title="Product" items={product} />
          <FooterCol title="Company" items={company} />
          <FooterCol title="Legal" items={legal} />
        </div>
        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border/50 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <div>© {new Date().getFullYear()} {APP_NAME} by {PARENT_BRAND_NAME}, {COMPANY_LOCATION}. All rights reserved.</div>
          <button
            type="button"
            onClick={() => alert("Cookie preferences will appear here.")}
            className="hover:text-foreground"
          >
            Manage cookies
          </button>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, items }: { title: string; items: { to: any; label: string }[] }) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-widest text-foreground">{title}</div>
      <ul className="mt-3 space-y-2">
        {items.map((it) => (
          <li key={it.label}>
            <Link to={it.to} className="text-sm text-muted-foreground hover:text-foreground">
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}