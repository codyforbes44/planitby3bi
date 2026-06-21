import { createFileRoute } from "@tanstack/react-router";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";

export const Route = createFileRoute("/changelog")({
  head: () => ({
    meta: [
      { title: "Changelog — plan.It" },
      { name: "description", content: "What's new in plan.It." },
      { property: "og:title", content: "Changelog — plan.It" },
      { property: "og:description", content: "What's new in plan.It." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/changelog" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/changelog" },
    ],
  }),
  component: Changelog,
});

const entries = [
  {
    date: "Jun 21, 2026",
    version: "1.0",
    title: "Public launch",
    items: [
      "Pricing with Free, Pro, and Family tiers",
      "14-day Pro trial on every new account",
      "Marketing site and legal pages",
    ],
  },
  {
    date: "Jun 18, 2026",
    version: "0.9",
    title: "Custom categories",
    items: ["Create, rename, reorder, and archive your own task categories"],
  },
  {
    date: "Jun 15, 2026",
    version: "0.8",
    title: "Smart grocery list",
    items: ["Quick add with natural-language parsing", "Aisle grouping in shopping mode", "Running price total"],
  },
  {
    date: "Jun 10, 2026",
    version: "0.7",
    title: "Calendar & history",
    items: ["Unified calendar across all sections", "Date-range filters everywhere", "Historic lookup"],
  },
  {
    date: "Jun 5, 2026",
    version: "0.6",
    title: "Reminders & settings",
    items: ["Per-section thresholds", "Notification channels", "Quiet hours"],
  },
];

function Changelog() {
  return (
    <MarketingLayout>
      <MarketingPage title="Changelog" subtitle="What's new, and what's coming.">
        <ol className="space-y-10 border-l border-border/60 pl-6">
          {entries.map((e) => (
            <li key={e.version} className="relative">
              <span className="absolute -left-[31px] mt-1.5 h-3 w-3 rounded-full border-2 border-primary bg-background" />
              <div className="text-xs uppercase tracking-widest text-muted-foreground">{e.date} · v{e.version}</div>
              <h2 className="mt-1 font-serif text-2xl">{e.title}</h2>
              <ul className="mt-3 space-y-1.5 text-sm">
                {e.items.map((it) => (
                  <li key={it} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </MarketingPage>
    </MarketingLayout>
  );
}