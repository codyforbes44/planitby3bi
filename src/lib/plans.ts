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
      "Expenses & priorities",
      "Mobile + desktop",
    ],
    notIncluded: [
      "Voice, Slack & email assistant",
      "Documents with AI digests",
      "Appointments & calendar sync",
      "Grocery, vault, reminders & reports",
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
      "Assistant on voice, Slack, email & chat",
      "Appointments with Google Calendar sync",
      "Documents with AI digests & reminders",
      "Smart Grocery with price tracking",
      "PIN-protected vault",
      "Reminders, recurring rollover, reports",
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
      "Shared documents & appointments",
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
/** Logo lockup: product name plus the 3BI attribution. */
export const BRAND_NAME = "plan.It by 3ʙɪ";
export const APP_TAGLINE = "Your calm operating system for daily life.";
export const APP_DESCRIPTION =
  "plan.It keeps your tasks, calendar, appointments, bills, documents, groceries, and priorities in one calm personal OS — with an assistant you can reach by voice, Slack, email, or chat. Start a 14-day Pro trial, no credit card.";
export const SUPPORT_EMAIL = "support@3bi.io";
export const SYSTEM_EMAIL = "x@3bi.io";
export const SUPPORT_PHONE = "580-238-4777";
export const SUPPORT_PHONE_TEL = "tel:+15802384777";
export const SUPPORT_PHONE_SMS = "sms:+15802384777";
export const PARENT_BRAND_NAME = "3BI";
export const PARENT_BRAND_URL = "https://3bi.io";
export const COMPANY_LOCATION = "Durant, OK";
export const COMPANY_NAME = "3BI";
export const JURISDICTION = "the State of Oklahoma";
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
      { label: "Categories & areas", values: { free: "1", pro: "Unlimited", family: "Unlimited" } },
      { label: "Priorities", values: { free: true, pro: true, family: true } },
      { label: "Expenses & bills", values: { free: true, pro: true, family: true } },
      { label: "Calendar history", values: { free: "7 days", pro: "Unlimited", family: "Unlimited" } },
      { label: "Mobile + desktop", values: { free: true, pro: true, family: true } },
    ],
  },
  {
    title: "Assistant",
    rows: [
      { label: "In-app chat & brain-dump", values: { free: false, pro: true, family: true } },
      { label: "Voice conversations", values: { free: false, pro: true, family: true } },
      { label: "Slack DMs, mentions & search", values: { free: false, pro: true, family: true } },
      { label: "Email command intake", values: { free: false, pro: true, family: true } },
      { label: "Confirmed outbound calls", values: { free: false, pro: true, family: true } },
      { label: "Custom looks & agent profiles", values: { free: false, pro: true, family: true } },
    ],
  },
  {
    title: "Premium features",
    rows: [
      { label: "Appointments + Google Calendar sync", values: { free: false, pro: true, family: true } },
      { label: "Document storage with AI digests", values: { free: false, pro: true, family: true } },
      { label: "Extract document dates into reminders", values: { free: false, pro: true, family: true } },
      { label: "PIN-protected vault", values: { free: false, pro: true, family: true } },
      { label: "Smart Grocery + price tracking", values: { free: false, pro: true, family: true } },
      { label: "Contacts & call history", values: { free: false, pro: true, family: true } },
      { label: "Reminders & recurring rollover", values: { free: false, pro: true, family: true } },
      { label: "Personal report PDF, CSV & calendar exports", values: { free: false, pro: true, family: true } },
    ],
  },
  {
    title: "Collaboration",
    rows: [
      { label: "Seats", values: { free: "1", pro: "1", family: "Up to 5" } },
      { label: "Shared categories & grocery list", values: { free: false, pro: false, family: true } },
      { label: "Shared documents & appointments", values: { free: false, pro: false, family: true } },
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
