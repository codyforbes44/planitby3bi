
## Scope

Eight related upgrades across Priorities, Expenses, Pawn, House, Business, To-do, Today dashboard, and a new Export action.

---

## 1. Full create dialogs (parity with edit)

Replace today's inline "name + amount" mini-forms with a "+ New" button that opens the same dialog as edit, just with empty defaults.

- **Priorities**: title, note
- **Expenses**: name, amount, category, due_date, recurrence, paid
- **Pawn**: item, amount, deadline, status
- **House / Business / To-do (tasks)**: title, due_date, project, recurrence

## 2. Bulk select & delete

Each list gets a checkbox column on the left (separate from the "done/paid" checkbox, placed at row start). Selecting one or more rows shows a sticky action bar with count + "Delete selected" + "Clear". Confirm before delete.

Server side: new `bulkDelete{Priorities|Expenses|Pawn|Tasks}` server functions taking `{ ids: string[] }`.

## 3. Sorting & filtering

A compact toolbar above each list (filter chips + sort dropdown).

- **Priorities**: filter by status (open/done/all); sort by position, created, alpha
- **Expenses**: filter by category (multi), paid status, recurrence; sort by amount, due date, name; min/max amount range
- **Pawn**: filter by status (active/redeemed/forfeited); sort by deadline, amount, item
- **Tasks (House/Business/To-do)**: filter by status (open/done), has-due-date; sort by due date, created, alpha

State held in URL search params via TanStack Router `validateSearch` so views are shareable and survive refresh.

## 4. Drag-and-drop & category moves

- **Priorities**: drag-to-reorder using `@dnd-kit/core` + `@dnd-kit/sortable`. Persist new `position` values in a single `reorderPriorities({ ids: string[] })` server fn.
- **Expenses**: each row gets a category dropdown (inline `Select`) editable in place; saves via existing `upsertExpense`. Edit dialog also gets the field. Categories are free-form text with quick presets (utility, insurance, loan, subscription, other).
- **Pawn**: status dropdown inline on each row (active/redeemed/forfeited) — replaces the Redeem button with a Select. Edit dialog already supports it.

## 5. Recurring support

Add `recurrence` text column (`none|daily|weekly|monthly|yearly`, default `none`) to `tasks` and `priorities`; `expenses` already has `recurrence` (default `monthly`).

UI: recurrence Select in the create/edit dialog for Expenses, Priorities (car-related or any), and Tasks.

Server: when an item is marked done/paid and `recurrence != none`, automatically insert a fresh copy with `due_date` advanced by the interval and the original archived/kept-done. Helper `rollRecurrence(row)` shared across functions.

## 6. Reminders & notifications

In-app reminders (web push not in scope). Two layers:

- **Visual**: a `<DueBadge dueDate />` component shows "today / tomorrow / in N days / Nd overdue" with color tone (already exists for Pawn — extract and reuse for Expenses + Tasks).
- **Browser notifications**: a `useReminders()` hook runs on the authenticated layout. On mount it requests `Notification.permission`, then every 60s checks loader data for items due today or overdue (and not yet alerted this session) and fires `new Notification(...)`. Stored "alerted" ids in `sessionStorage` to dedupe.

Specific seed items the user mentioned (driving tests, car window, alignment, all To-do tasks) are not special-cased — they just need a `due_date`. The create dialog will encourage setting one. As part of this change we'll add default due dates to the seeded priorities for "Jagar driving tests", "Car window", and "Alignment" via a small migration update.

## 7. Today dashboard summary cards

Rework `/` (Today) into three new cards alongside the existing lists:

- **What changed (last 24h)**: items created/updated/completed in last day, grouped by section. Reads `created_at` / `updated_at` server-side.
- **Upcoming (next 7 days)**: union of expenses.due_date, pawn.deadline, tasks.due_date sorted ascending, with section badge.
- **Suggested next actions**: deterministic rules (no AI call) — overdue pawn first, then today's expenses, then top open priority, then any task overdue. Each row has a one-click "Mark done / paid / redeemed" action.

New server fn `getDashboard()` returns `{ changed, upcoming, suggestions }` in one round-trip.

## 8. Export to CSV and PDF

Header button "Export" opens a small menu: **CSV (.zip)** or **PDF**.

- **CSV**: server fn `exportCsvBundle()` returns `{ files: { name, content }[] }` for priorities/expenses/pawn/tasks. Client zips with `jszip` and triggers download as `organization-YYYY-MM-DD.zip`.
- **PDF**: client-side render with `jspdf` + `jspdf-autotable`, one section per page, header with date + greeting. Single button, no server call needed.

---

## Technical details

### Files changed/created

- `supabase/migrations/<ts>_extras.sql` — add `recurrence text default 'none'` to `priorities` and `tasks`; add default `due_date` for seeded driving tests / car window / alignment priorities (update seed function).
- `src/lib/data.functions.ts` — add `bulkDelete*`, `reorderPriorities`, `getDashboard`, `exportCsvBundle`; extend upsert validators with `recurrence`; add recurrence rollover helper.
- `src/lib/recurrence.ts` — pure date math (`advance(date, recurrence)`).
- `src/components/list-toolbar.tsx` — filter chips + sort dropdown + bulk action bar.
- `src/components/due-badge.tsx` — extracted from pawn.
- `src/components/sortable-list.tsx` — dnd-kit wrapper used by Priorities.
- `src/components/export-menu.tsx` — header dropdown (CSV/PDF).
- `src/hooks/use-reminders.ts` — Notification API loop on `_authenticated/route.tsx`.
- `src/routes/_authenticated/{priorities,expenses,pawn,house,business,todo}.tsx` — rewire to use shared toolbar, bulk select, new dialogs, sort/filter via `Route.useSearch()`.
- `src/routes/_authenticated/index.tsx` — three new cards driven by `getDashboard`.
- `src/components/task-list.tsx` — accept `recurrence` field, bulk-select API, sort/filter props.
- `package.json` — add `@dnd-kit/core`, `@dnd-kit/sortable`, `jszip`, `jspdf`, `jspdf-autotable`.

### Search-param shape (per route)

```ts
{ q?: string; status?: 'open'|'done'|'all'; sort?: string; category?: string[]; min?: number; max?: number }
```

### Out of scope (v1)

- Server-scheduled email/SMS reminders (browser notifications only).
- Cross-device push (requires service worker + VAPID).
- Per-user notification preferences UI (uses browser permission only).
- Encrypted exports / cloud backup destinations.
- Calendar (.ics) export — can add later if useful.
