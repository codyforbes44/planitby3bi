import {
  CalendarDays, ShoppingBasket, Star, Receipt, Sparkles, ListChecks, Bell,
  FileText, Lock, Home, Briefcase, Users, PhoneCall, Mail, MessageSquare,
  Mic, Search, FileDown, CalendarCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface Capability {
  icon: LucideIcon;
  title: string;
  body: string;
  bullets: string[];
  pro?: boolean;
}

/** The assistant channels — the biggest platform change since launch. */
export const CHANNELS: Capability[] = [
  {
    icon: Mic,
    title: "Voice",
    body: "Call or talk to your assistant and it acts on your real data — add a bill, move an appointment, read back what's due.",
    bullets: ["Real-time voice conversations", "Reads and writes every category", "Can place confirmed outbound calls"],
    pro: true,
  },
  {
    icon: MessageSquare,
    title: "Slack",
    body: "Invite the assistant to a channel or DM it. Same brain, same tools — with private and vault items held back.",
    bullets: ["DMs, @mentions, channel replies", "Thread memory", "Cross-category `find` search"],
    pro: true,
  },
  {
    icon: Mail,
    title: "Email",
    body: "Send a subject line like “add expense” or “upd task” and the assistant asks for anything missing, then files it.",
    bullets: ["Shorthand subject commands", "Attachments land in Documents", "Confirmation reply every time"],
    pro: true,
  },
  {
    icon: Sparkles,
    title: "In-app chat",
    body: "A full-screen assistant with selectable looks. Brain-dump a paragraph and it sorts into the right lists.",
    bullets: ["Custom background gallery", "Switchable agent profiles", "Same tool catalog as voice"],
    pro: true,
  },
];

/** Core product modules. */
export const MODULES: Capability[] = [
  {
    icon: ListChecks,
    title: "Today",
    body: "One calm screen with the few things that move the day forward — top priority, what's due, what changed.",
    bullets: ["Right-now suggestions", "Activity log", "One-tap completion"],
  },
  {
    icon: CalendarDays,
    title: "Calendar & history",
    body: "Every task, bill, appointment, and deadline on one timeline you can search and filter by section.",
    bullets: ["Month, week, agenda views", "Range filters everywhere", "Unlimited history on Pro"],
  },
  {
    icon: CalendarCheck,
    title: "Appointments",
    body: "One-time and recurring appointments that sync straight to your Google Calendar, both directions.",
    bullets: ["Google Calendar sync", "Recurring schedules", "Reminders before they hit"],
    pro: true,
  },
  {
    icon: Receipt,
    title: "Expenses & bills",
    body: "Plain, honest bill tracking with the payment account on file. Paid recurring bills archive and the next one appears.",
    bullets: ["Payment account name + last 4", "Auto rollover of recurring bills", "Reimbursement reports"],
  },
  {
    icon: FileText,
    title: "Documents",
    body: "Upload bills, notices, and statements. Each one gets an AI digest — parties, amounts, dates — and can be attached anywhere.",
    bullets: ["Structured summaries with versions", "Extract dates into reminders", "Attach to items or a phone call"],
    pro: true,
  },
  {
    icon: ShoppingBasket,
    title: "Smart Grocery",
    body: "Quick-add with natural-language parsing. Shopping mode groups by aisle and tallies the bill as you go.",
    bullets: ["Quantity, unit, aisle, notes", "Running price total", "Recent-item suggestions"],
    pro: true,
  },
  {
    icon: Star,
    title: "Priorities",
    body: "Rank the handful of things that matter this week. Drag to re-rank. Carry forward what isn't done.",
    bullets: ["Drag-reorder", "Due dates & recurrence", "Surfaced on Today"],
  },
  {
    icon: Home,
    title: "House & Business",
    body: "Separate areas for home projects and work, each with their own lists, so nothing bleeds together.",
    bullets: ["Custom categories", "Per-area task lists", "Pinnable, reorderable sidebar"],
  },
  {
    icon: Lock,
    title: "Vault",
    body: "PIN-protected storage for the details you'd rather not keep in a notes app. Verified server-side, never on Slack.",
    bullets: ["Server-verified PIN", "Excluded from Slack and search", "Separate audit trail"],
    pro: true,
  },
  {
    icon: Users,
    title: "Contacts & calls",
    body: "People, numbers, and the calls you've made or scheduled — with call notes kept next to the record.",
    bullets: ["Contact records", "Scheduled outbound calls", "Call history"],
    pro: true,
  },
  {
    icon: Bell,
    title: "Reminders",
    body: "Notifications for what needs doing, when it needs doing. Thresholds and quiet hours in Settings.",
    bullets: ["In-app + browser", "Per-section thresholds", "Overnight recurring rollover"],
    pro: true,
  },
  {
    icon: FileDown,
    title: "Reports & exports",
    body: "A designed multi-page personal report PDF, plus CSV exports for tax time and reimbursement claims.",
    bullets: ["Personal report PDF with charts", "CSV & calendar exports", "Reimbursement summaries"],
    pro: true,
  },
];

export const HOW_IT_WORKS = [
  { icon: Sparkles, title: "Dump it anywhere", body: "Type it, say it, Slack it, or email it. Nothing has to be formatted." },
  { icon: Search, title: "It files itself", body: "The assistant picks the right category, date, and amount — and asks when it's unsure." },
  { icon: PhoneCall, title: "It follows up", body: "Reminders, recurring rollovers, calendar sync, and calls happen without you chasing them." },
];

export const TRUST_POINTS = [
  { title: "Your data, row-locked", body: "Every record is scoped to your account at the database level — not just in the UI." },
  { title: "Private stays private", body: "Vault items and admin tools are blocked on Slack and excluded from search results." },
  { title: "Confirmed before it acts", body: "Deletes and outbound calls require an explicit confirmation step from you." },
  { title: "No data selling. Ever.", body: "We make money from subscriptions. That's the whole model." },
];

export const FAQS = [
  { q: "Do you take a credit card to start?", a: "No. Your 14-day Pro trial starts the moment you create an account. Add a card only when you want to keep going." },
  { q: "Which assistant channels are included?", a: "In-app chat, voice, email intake, and Slack all run on the same brain and the same tool catalog on Pro and Family plans." },
  { q: "Can the assistant really change my data?", a: "Yes — it can add, update, and delete across every category, and it confirms with you before destructive actions or outbound calls." },
  { q: "Is my private information safe on Slack?", a: "Vault entries, admin tools, and real phone calls are blocked over Slack. Those stay in the app and voice channels only." },
  { q: "Can I cancel anytime?", a: "Yes. Cancel in one click from your Billing page. You keep access until the period ends." },
  { q: "What happens after my trial ends?", a: "Your account moves to the Free plan — premium features go read-only, your data stays intact, and you can upgrade whenever." },
  { q: "Family plan — how do seats work?", a: "Family includes up to 5 seats. The owner invites by email; members get their own account sharing family categories and the grocery list." },
  { q: "Do you offer refunds?", a: "If something goes wrong in your first 14 days post-trial, email us and we'll make it right. See the Refund Policy for details." },
];

export const BUSINESS_ICON = Briefcase;
