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
      "AI assistant",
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
export const SUPPORT_EMAIL = "support@plan-it.app"; // TODO: replace before launch
export const COMPANY_NAME = "plan.It"; // TODO: replace with legal entity