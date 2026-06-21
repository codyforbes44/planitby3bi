import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarDays, ShoppingBasket, Star, Receipt, Coins, Sparkles, ListChecks, Bell,
} from "lucide-react";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Features — plan.It" },
      { name: "description", content: "A full tour of plan.It: today, calendar, grocery, priorities, expenses, pawn tracker, AI assistant, and reminders." },
      { property: "og:title", content: "Features — plan.It" },
      { property: "og:description", content: "A full tour of plan.It." },
      { property: "og:type", content: "website" },
    
      { property: "og:url", content: "https://happy-life-manager.lovable.app/features" },
      { name: "twitter:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
      { property: "og:image", content: "https://happy-life-manager.lovable.app/og-default.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://happy-life-manager.lovable.app/features" },
    ],
  }),
  component: Features,
});

const sections = [
  { icon: ListChecks, title: "Today", body: "A single, calm screen with the few things that move the day forward — top priority, what's due, and what's changed in the last 24 hours.", bullets: ["Right-now suggestion engine", "Activity log", "One-tap completion"] },
  { icon: CalendarDays, title: "Calendar & history", body: "Every task, bill, priority, and pawn deadline on a single timeline. Search, filter by section, and pull up any past month.", bullets: ["Month, week, agenda views", "Unlimited history (Pro)", "Range filters everywhere"] },
  { icon: ShoppingBasket, title: "Smart grocery", body: "Quick-add with natural-language parsing — type \"2 lb chicken\" and it sorts itself. Shopping mode groups by aisle and tallies the bill.", bullets: ["Quantity, unit, aisle, notes", "Running price total", "Recent-item suggestions"] },
  { icon: Star, title: "Priorities", body: "Rank the small handful of things that matter most this week. Drag to re-rank. Carry forward what isn't done.", bullets: ["Drag-reorder", "Due dates & recurrence", "Top-of-mind anywhere"] },
  { icon: Receipt, title: "Expenses", body: "Plain, honest bill tracking. Mark paid, set recurrence, see what's coming, export when tax time arrives.", bullets: ["Recurring expenses", "CSV/PDF export (Pro)", "Paid history"] },
  { icon: Coins, title: "Pawn tracker", body: "Track redeem deadlines so nothing slips. Get notified before a deadline passes.", bullets: ["Per-item deadlines", "Active/redeemed status", "Same-day alerts"] },
  { icon: Sparkles, title: "AI assistant", body: "Brain-dump a paragraph and it sorts into the right list. Ask it to plan tomorrow, prune duplicates, or summarize your week.", bullets: ["Plain-language input", "Built-in models — no setup", "Pro feature"] },
  { icon: Bell, title: "Reminders", body: "Notifications for what needs doing — when it needs doing. Choose channels and thresholds in Settings.", bullets: ["In-app + browser", "Per-section thresholds", "Quiet hours"] },
];

function Features() {
  return (
    <MarketingLayout>
      <MarketingPage
        title="Built for the small chaos of every day."
        subtitle="Eight calm modules. They talk to each other so you don't have to repeat yourself."
      >
        <div className="space-y-16">
          {sections.map((s, i) => (
            <div key={s.title} className={`grid gap-8 sm:grid-cols-[1fr_2fr] sm:items-start ${i % 2 ? "" : ""}`}>
              <div>
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
                  <s.icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 font-serif text-2xl">{s.title}</h2>
              </div>
              <div>
                <p className="text-muted-foreground">{s.body}</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-20 rounded-2xl border border-primary/30 bg-primary/5 p-8 text-center">
          <h3 className="font-serif text-2xl">Try the full thing free for 14 days.</h3>
          <p className="mt-2 text-sm text-muted-foreground">No credit card. Cancel anytime.</p>
          <Link to="/auth" className="mt-5 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground">
            Start free trial
          </Link>
        </div>
      </MarketingPage>
    </MarketingLayout>
  );
}