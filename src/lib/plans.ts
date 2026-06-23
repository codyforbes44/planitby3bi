export type PlanId = "free" | "pro" | "family";
export type BillingCycle = "monthly" | "yearly";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  priceMonthly: number;
  priceYearly: number;
  cta: string;
  highlight?: boolean;
  features: string[];
  notIncluded?: string[];
  seats: number;
}

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    tagline: "The essentials, forever.",
    priceMonthly: 0,
    priceYearly: 0,
    cta: "Start free",
    seats: 1,
    features: [
      "Today dashboard",
      "Up to 25 tasks",
      "1 category",
      "7 days of history",
      "Mobile + desktop",
    ],
    notIncluded: [
      "Grocery list",
      "AI Assistant",
      "Reminders & exports",
      "Unlimited calendar history",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "Everything to run your life.",
    priceMonthly: 6,
    priceYearly: 48,
    cta: "Start 14-day trial",
    highlight: true,
    seats: 1,
    features: [
      "Unlimited tasks & categories",
      "Full calendar + unlimited history",
      "Smart grocery list with price tracking",
      "AI assistant & brain-dump",
      "Reminders, recurring items, exports",
      "Priority support",
    ],
  },
  {
    id: "family",
    name: "Family",
    tagline: "Everyone, on the same page.",
    priceMonthly: 10,
    priceYearly: 80,
    cta: "Start 14-day trial",
    seats: 5,
    features: [
      "Everything in Pro",
      "Up to 5 seats",
      "Shared categories & grocery list",
      "Per-seat task assignment",
      "Family billing portal",
    ],
  },
];

export function planById(id: PlanId): Plan {
  return PLANS.find((p) => p.id === id)!;
}

export function planPrice(plan: Plan, cycle: BillingCycle): number {
  return cycle === "monthly" ? plan.priceMonthly : plan.priceYearly;
}

export function monthlyEquivalent(plan: Plan, cycle: BillingCycle): number {
  if (plan.priceMonthly === 0) return 0;
  return cycle === "monthly" ? plan.priceMonthly : plan.priceYearly / 12;
}

export const TRIAL_DAYS = 14;

export const APP_NAME = "plan.It";
export const APP_TAGLINE = "Your calm operating system for daily life.";
export const APP_DESCRIPTION =
  "plan.It brings your tasks, calendar, groceries, bills, and priorities into one calm, beautifully simple personal OS. Start a 14-day Pro trial — no credit card.";
export const SUPPORT_EMAIL = "hello@planit.me";
export const COMPANY_NAME = "plan.It";
export const JURISDICTION = "the United States";
export const EFFECTIVE_DATE = "June 21, 2026";

// Feature comparison matrix shown on /pricing and /billing.
// Value: true = included, false = not included, string = qualified note.
export type PlanCellValue = boolean | string;
export interface ComparisonRow {
  label: string;
  values: Record<PlanId, PlanCellValue>;
}
export interface ComparisonGroup {
  title: string;
  rows: ComparisonRow[];
}

export const PLAN_COMPARISON: ComparisonGroup[] = [
  {
    title: "Core",
    rows: [
      { label: "Today dashboard", values: { free: true, pro: true, family: true } },
      { label: "Tasks", values: { free: "Up to 25", pro: "Unlimited", family: "Unlimited" } },
      { label: "Categories", values: { free: "1", pro: "Unlimited", family: "Unlimited" } },
      { label: "Calendar history", values: { free: "7 days", pro: "Unlimited", family: "Unlimited" } },
      { label: "Mobile + desktop", values: { free: true, pro: true, family: true } },
    ],
  },
  {
    title: "Premium features",
    rows: [
      { label: "Smart grocery list", values: { free: false, pro: true, family: true } },
      { label: "Price tracking", values: { free: false, pro: true, family: true } },
      { label: "AI assistant & brain-dump", values: { free: false, pro: true, family: true } },
      { label: "Reminders & recurring items", values: { free: false, pro: true, family: true } },
      { label: "CSV & calendar exports", values: { free: false, pro: true, family: true } },
    ],
  },
  {
    title: "Collaboration",
    rows: [
      { label: "Seats", values: { free: "1", pro: "1", family: "Up to 5" } },
      { label: "Shared categories & grocery list", values: { free: false, pro: false, family: true } },
      { label: "Per-seat task assignment", values: { free: false, pro: false, family: true } },
      { label: "Family billing portal", values: { free: false, pro: false, family: true } },
    ],
  },
  {
    title: "Support",
    rows: [
      { label: "Community support", values: { free: true, pro: true, family: true } },
      { label: "Priority email support", values: { free: false, pro: true, family: true } },
    ],
  },
];