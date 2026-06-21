
## Goal

Add a unified Calendar workspace and date-range tools across the app so the user can plan forward (any day, week, month) and look back at what was done/paid/completed historically.

## New route — `/calendar`

A single page with three views, switched in the header and persisted in the URL:

- **Month** — grid of days; each cell shows up to 3 item chips (priority / task / expense / pawn), with a "+N more" overflow.
- **Week** — 7-day strip with full item titles, amount totals at the bottom.
- **Agenda** — chronological list grouped by day, ideal on mobile and for long horizons.

Header controls:
- Prev / Today / Next (keyboard: `←` `→` `t`).
- Date jumper (date input + popover calendar).
- Type filters: Priorities · Expenses · Pawn · Tasks (multi-select chips, persisted in URL).
- "Show completed" toggle for historic lookup.
- Active range label (e.g. "Jun 1 – Jun 30").

Day click → bottom **Sheet** (mobile) / side panel (desktop) listing every item due that day with inline toggle (done/paid) and an Edit link that opens the existing edit dialog of the right section.

## URL state (search params)

```
/calendar?view=month&date=2026-06-21&kinds=prio,exp,task,pawn&completed=0
```

Validated with `zodValidator` + `fallback`. Bookmarkable, shareable, and survives reload. Range is derived from `view` + `date`.

## Date range management on list pages

A new **`<RangePicker>`** added to the existing `ListToolbar` for Priorities, Expenses, Pawn, House, Business, To-do. Presets: All · Today · This week · This month · Last 30 days · Custom… (popover with two calendars). Selection writes to URL search params using the same schema, so the range survives navigation.

The active range filters by `due_date` (priorities/expenses/tasks) or `deadline` (pawn). When "Custom" is set, an X chip clears the range.

## Historic lookup

Two complementary surfaces:

1. **History tab in Calendar** — toggling "Show completed" overlays items whose `done = true` / `paid = true` / `status ∈ {redeemed, forfeited}` onto the same grid, anchored by `updated_at` (closest available "completed" timestamp). Completed items render muted with a check icon.
2. **`/history` route** — chronological list (newest first) of all "closed" items in the selected range with filters by kind. Useful for monthly reviews. Uses the same `RangePicker`.

We do not add a `completed_at` column in this pass; `updated_at` is a reasonable proxy because the only late mutation paths on closed items are user re-edits (rare). Called out as a known limitation; can be promoted to a real column later.

## Server functions (new, in `src/lib/data.functions.ts`)

- `listByRange({ from, to, kinds })` — single round-trip that returns the four arrays filtered by date in SQL (`due_date` / `deadline` between `from` and `to`, plus an OR on `updated_at` in range when `kinds` includes a "completed" view). Cached per range via TanStack Query.
- `listHistory({ from, to })` — closed items only (`done = true`, `paid = true`, pawn `status != active`) in range, ordered by `updated_at desc`.

Both follow the existing `requireSupabaseAuth` pattern, return plain DTOs, and reuse current RLS — no schema or migration changes.

## Components (new)

- `src/components/calendar/month-grid.tsx` — virtualized-friendly 6-row month grid; per-cell chip stack with overflow.
- `src/components/calendar/week-strip.tsx`
- `src/components/calendar/agenda.tsx`
- `src/components/calendar/day-sheet.tsx` — bottom sheet / side panel for a single day.
- `src/components/calendar/event-chip.tsx` — color-coded by kind (uses semantic tokens, no hard-coded colors).
- `src/components/range-picker.tsx` — preset list + custom range popover; wired to URL search params via a small `useRangeSearch()` helper.
- `src/components/calendar/calendar-toolbar.tsx` — prev/today/next, jumper, kind filters, view switch.

## Navigation

- Add **Calendar** and **History** entries to `app-sidebar.tsx` and reshuffle `bottom-nav.tsx` (replace one less-used item with Calendar; History stays sidebar-only).
- Today dashboard gains an "Open in calendar" link on the upcoming-items card.

## Out of scope (for now)

- Drag-and-drop reschedule on the calendar.
- iCal/Google Calendar export.
- Native `completed_at` column (using `updated_at` proxy).
- Recurring-instance expansion beyond what's already stored — only existing rows are shown.

## Acceptance checklist

- `/calendar` renders month/week/agenda; all three honor URL search params.
- Day click opens a panel that mirrors edit dialogs from the source section.
- Type-filter chips and "Show completed" toggle persist via the URL.
- Every list page gains a working Range filter with the same presets.
- `/history` lists closed items in the selected range with kind filters.
- Keyboard navigation (`←` `→` `t`) works on calendar.
- Mobile: agenda + bottom-sheet day panel; min 44px touch targets; safe-area aware.
- Typecheck and existing tests pass; no changes to schema or existing server fns' signatures.
