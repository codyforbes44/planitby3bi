export type ChangelogTag = "Feature" | "Fix" | "Security" | "Improvement";

export interface ChangelogEntry {
  date: string;        // human-readable
  isoDate: string;     // RFC-3339 for RSS / sorting
  version: string;
  title: string;
  tag: ChangelogTag;
  items: string[];
}

/**
 * Changelog content collection. New entries go at the top.
 * Keep `isoDate` accurate — it drives RSS pubDate and sort order.
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "Jun 21, 2026",
    isoDate: "2026-06-21",
    version: "1.0",
    title: "Public launch",
    tag: "Feature",
    items: [
      "Pricing with Free, Pro, and Family tiers",
      "14-day Pro trial on every new account",
      "Marketing site and legal pages",
    ],
  },
  {
    date: "Jun 18, 2026",
    isoDate: "2026-06-18",
    version: "0.9",
    title: "Custom categories",
    tag: "Feature",
    items: ["Create, rename, reorder, and archive your own task categories"],
  },
  {
    date: "Jun 15, 2026",
    isoDate: "2026-06-15",
    version: "0.8",
    title: "Smart Grocery list",
    tag: "Feature",
    items: [
      "Quick add with natural-language parsing",
      "Aisle grouping in shopping mode",
      "Running price total",
    ],
  },
  {
    date: "Jun 10, 2026",
    isoDate: "2026-06-10",
    version: "0.7",
    title: "Calendar & history",
    tag: "Feature",
    items: [
      "Unified calendar across all sections",
      "Date-range filters everywhere",
      "Historic lookup",
    ],
  },
  {
    date: "Jun 5, 2026",
    isoDate: "2026-06-05",
    version: "0.6",
    title: "Reminders & settings",
    tag: "Improvement",
    items: ["Per-section thresholds", "Notification channels", "Quiet hours"],
  },
];