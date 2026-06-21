# Personal Organization Platform

A warm, paper-feeling command center for everything you're tracking — priorities, expenses, pawn redemptions, house, business, and to-dos — with a Today dashboard, cloud sync across devices, and an AI assistant that helps you capture and organize fast.

## Visual direction

- "Warm paper" palette: cream background (#FBF7EE), deep ink text (#1F1B16), muted clay (#8A7E6A), terracotta accent (#B4541A).
- Typography: Fraunces (serif headings, slightly editorial) + Inter (clean body). Generous line-height, calm density.
- Subtle paper texture on surfaces, soft warm shadows, rounded-md corners, no harsh blue/purple "SaaS" feel.
- Light mode primary; quiet dark mode included.

## Information architecture

Sidebar (collapsible) with these sections:

1. **Today** (dashboard) — default landing
2. **Priorities**
3. **Expenses**
4. **Pawn**
5. **House**
6. **Business**
7. **To-do**
8. **Assistant** (AI chat)
9. **Settings**

Top header has a global "quick add" input and the sidebar toggle.

## Today dashboard

Hero card: date (June 21, 2026), greeting, count of what's due today + total $ due this week.

Cards/sections:
- **Priorities** — your 5 starred items, drag to reorder, click to open.
- **Pawn — redeem soon** — items sorted by deadline with countdown chips (Overdue / Today / Tomorrow / In N days), redemption $ shown.
- **Expenses this month** — total + per-bill list with paid checkbox.
- **Tasks for today** — combined house/business/to-do items due today.
- **AI nudge** — one-line suggestion from the assistant ("3 pawn items expire this week — want to triage?").

## Modules (each is a clean list page)

- **Priorities**: title, optional note, reorderable.
- **Expenses**: name, amount, category, due date / recurrence (monthly default), paid toggle, monthly total.
- **Pawn**: item, redemption $, deadline date, status (active / redeemed / forfeited), days-left chip.
- **House**: task, optional due date, done toggle.
- **Business**: task, optional project tag, due date, done toggle.
- **To-do**: task, optional due date, done toggle.

All modules support: add, edit inline, complete/archive, delete, search, filter by status.

## Initial data seed

On first sign-in, your June 20, 2026 list is seeded exactly:
- Priorities: Jagar car, Jagar driving tests, Car window, Alignment, Trustee
- Expenses: eBay $35, Ally $525, Storage $60, T-Mobile $105, Health Ins $35, Car insurance $175
- Pawn: Flashlight $12 (06/30), Oculus $60 (06/20), Shoes $36 (06/21)
- House: Linoleum, Paint, Trash day
- Business: Email campaign, Buyer ZIP Codes, GoDaddy, V – Auto, Tekion
- To-do: Change address, Lease agreement, Vehicle registration, License, Amazon, Facebook, Loom, 11 labs, Wallpaper

## AI assistant

Persistent chat panel (Assistant route + slide-over from anywhere) that can:
- Capture: paste a brain-dump, it parses and files items into the right modules with dates/amounts.
- Triage: "what should I do today?", "which pawn items are urgent?", "summarize my expenses".
- Reschedule / mark done / add via natural language.
- Daily summary on the Today card.

Streaming chat with message history saved per user.

## Auth & data

- Lovable Cloud sign-in: email/password + Google.
- All data scoped to the signed-in user with row-level security.
- Tables: `priorities`, `expenses`, `pawn_items`, `tasks` (with `area` = house/business/todo), `chat_messages`.

## Technical notes

- TanStack Start routes: `/` (Today), `/priorities`, `/expenses`, `/pawn`, `/house`, `/business`, `/todo`, `/assistant`, `/settings`, plus `/auth` and `_authenticated` layout.
- Shadcn sidebar, dialogs, inputs, checkboxes, date picker, sonner toasts.
- Server functions for CRUD; AI assistant via Lovable AI Gateway (`google/gemini-3-flash-preview`) with tool-calling to mutate items.
- Migrations create tables with GRANTs, RLS, and a trigger to seed the initial data for the first user.
- Fonts via @fontsource (Fraunces, Inter).

## Out of scope (for v1)

- Mobile native app (responsive web works on phone).
- Notifications / email reminders.
- Sharing or multi-user collaboration.
- File attachments.

Say "build it" and I'll start.
