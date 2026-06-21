## Goal

Refactor the entire app — shell, dashboard, lists, dialogs, assistant — so every page is best-in-class on a 360px phone first, then scales gracefully to tablet and desktop. No data-model or server-function changes; this is a presentation and interaction overhaul.

## Audit — what's wrong today

**Cross-cutting**
- Every list row crams 6-9 controls on a single horizontal `flex`. On mobile the title clips, the right-side icons run off-screen, and tap targets overlap.
- Two checkboxes side by side on every row (Select + Done / Paid). Confusing with a thumb.
- Edit/Delete are bare `<button>`s with 16px icons at `opacity-60`; no hover on touch, no 44×44 tap target.
- Native `confirm()` for delete — jarring, unstyled, not screen-reader friendly.
- `PageShell` is `px-6 py-10 max-w-4xl` — wastes mobile width, oversized vertical rhythm, header buttons get pushed out of view.
- Toolbar `flex flex-wrap` produces three stacked rows of chrome on phones (search, filters, extras) before any content.
- No loading skeletons; `useQuery` initial state is silent.
- Sticky header has no safe-area padding; BulkBar overlaps iOS home indicator.
- `h-screen` / `h-[calc(100vh-3rem)]` used instead of `h-dvh` — breaks with mobile URL bar.
- Sidebar can't be summoned on mobile (only `collapsible="icon"`); needs `offcanvas` behavior on small screens.

**Per page**
- **Today (`/`)**: 5 large stacked cards each call `<Empty>`; the hero greeting eats the fold on phones. Suggestions list uses tiny custom Check buttons (<24px), unreachable by thumb.
- **Priorities**: drag handle always visible; tap-on-row does nothing; position bubble duplicates list order.
- **Expenses**: row has 8 columns (select, paid checkbox, name+badge column, category select, amount, edit, delete) — completely breaks under 500px. `min`/`max` inputs in toolbar add two more chips.
- **Pawn**: similar density; deadline shown twice (text + DueBadge).
- **House / Business / Todo**: identical `TaskList` issues, plus header `Button` is right-aligned without a sticky anchor — scrolls off.
- **Assistant**: `h-[calc(100vh-3rem)]` clips on mobile Safari; composer not pinned with safe-area; no character-count or stop-streaming button.

## Design principles

1. **Mobile first, content first.** One column. Search and key actions always reachable with one thumb.
2. **One primary action per row.** Tap the row body = toggle. Long-press or explicit "select" = multi-select. Edit/Delete in a kebab menu, not crammed inline.
3. **Disclosure over density.** Filters live behind a `Sheet` on mobile, inline on `≥md`.
4. **44px everywhere.** All interactive elements meet WCAG/AA.
5. **Real shadcn primitives.** AlertDialog for confirms, DropdownMenu for kebabs, Sheet for filter panels, Drawer for the row's quick-actions on mobile.
6. **Same data model.** All server functions, schema, hooks unchanged.

## Target experience

### Shell

- `AppSidebar` becomes `collapsible="offcanvas"` on `<md`, `collapsible="icon"` on `≥md`.
- Header reorganized: trigger · current section title · spacer · ExportMenu kebab · "+ New" contextual button (route-aware).
- Header gets `pt-[env(safe-area-inset-top)]`; main uses `min-h-dvh`.
- Bottom nav (`fixed bottom-0 sm:hidden`) with 5 primary destinations (Today / Priorities / Expenses / Tasks / Assistant) — modern app navigation on phones; sidebar stays the source of truth on desktop.

### PageShell

- New responsive variant: `px-4 py-5 sm:px-6 sm:py-8 max-w-4xl`.
- Title row uses `grid-cols-[minmax(0,1fr)_auto]` + `min-w-0` + `truncate` per responsive-layout rules so the New button never pushes the title.
- Subtitle hidden on `<sm` to save vertical space; available via small "i" tooltip.

### Lists (Priorities, Expenses, Pawn, Tasks)

Single shared row layout via a new `<ListItem>` primitive:

```text
┌──────────────────────────────────────┐
│ ◯  Title here, can wrap one line     │   ← whole row = tap to toggle
│    note · in 3d · monthly      ⋯     │   ← meta below; kebab on right
└──────────────────────────────────────┘
```

- Leading control is the toggle (done/paid). Long-press anywhere = enter select mode → leading control becomes a checkbox.
- Trailing kebab opens a DropdownMenu with Edit, Delete, and quick category/status changes.
- Drag-to-reorder gated behind a header **"Reorder"** toggle (Priorities only). When on, leading control is replaced by a drag handle and tap-to-toggle is disabled; keyboard sensor added (`sortableKeyboardCoordinates`).
- Empty state: friendly illustration block with a "New …" CTA.
- Loading state: 3 skeleton rows.
- Optimistic done/paid toggles via `qc.setQueryData`.

### Toolbar

`ListToolbar` rebuilt:
- Mobile: search full width + `Filters` button (count badge) → opens a `Sheet` containing status, sort, category, min/max, etc.
- Desktop (`≥md`): single row — search, segmented `ToggleGroup` for status, sort `Select`, inline extras.
- All chips use design tokens (no arbitrary colors).

### Bulk actions

`BulkBar` becomes a `Drawer`-style bar pinned with `pb-[env(safe-area-inset-bottom)]`, shows count + Delete + Clear + (where applicable) "Mark all paid/done".

### Dialogs → mobile-friendly

- New `<ResponsiveDialog>` wrapper: renders shadcn `Drawer` (vaul) on `<sm`, `Dialog` on `≥sm`. Form body identical.
- `max-h-[85dvh] overflow-y-auto`, no `autoFocus` on phones (it forces keyboard before the user reads the form).
- Form grids collapse to single column on `<sm` (date and recurrence stack).
- Date input wrapped in a button-styled trigger to avoid the native iOS picker placement bug.

### Today

- New top section: a single "Right now" card that surfaces the single most urgent suggestion (huge tap target) + 2 secondary chips.
- Cards collapse to a vertical stack on mobile with `snap-x` carousel option for the four summary cards (Priorities, Pawn, Expenses, Tasks).
- "Ask the assistant" CTA stays at the bottom; FAB version on mobile.
- All counts/skeletons handled while loading.

### Assistant

- `h-dvh` based layout with sticky composer that respects safe-area.
- Composer gets a Stop button when `status === "streaming"`.
- Suggestion chips become horizontal `snap-x` row on mobile.
- Auto-resize textarea up to 6 rows.

### Confirmations

- New `<ConfirmDialog>` (AlertDialog) replaces every `confirm()` call site. Single component used by all routes.

### Accessibility & polish

- Every icon button uses shadcn `Button size="icon"` with explicit `aria-label`.
- `min-h-11 min-w-11` on all touch targets.
- `<main>` is the single landmark in the shell; route components stop emitting their own.
- DueBadge gets `aria-label` ("Due today" / "3 days overdue").
- Focus rings via tokens; never removed.
- `prefers-reduced-motion` respected on swipe/drag animations.

## File plan

### New components
- `src/components/list-item.tsx` — shared row primitive (leading toggle, body, kebab menu, select-mode, long-press).
- `src/components/responsive-dialog.tsx` — Drawer/Dialog switch.
- `src/components/confirm-dialog.tsx` — AlertDialog wrapper, `useConfirm()` hook.
- `src/components/filter-sheet.tsx` — mobile filter Sheet used by `ListToolbar`.
- `src/components/empty-state.tsx` — shared empty-state block with CTA slot.
- `src/components/list-skeleton.tsx` — 3-row skeleton.
- `src/components/bottom-nav.tsx` — mobile bottom nav.
- `src/hooks/use-media-query.ts` — tiny matchMedia hook.
- `src/hooks/use-long-press.ts` — pointer-event long-press hook.

### Updated
- `src/routes/_authenticated/route.tsx` — header redesign, bottom nav, safe-area, dvh, single `<main>`.
- `src/components/app-sidebar.tsx` — `offcanvas` on mobile, `icon` on desktop.
- `src/components/page-shell.tsx` — responsive padding/typography.
- `src/components/list-toolbar.tsx` — mobile Sheet, desktop inline.
- `src/components/due-badge.tsx` — `aria-label`.
- `src/components/export-menu.tsx` — pull behind kebab on mobile.
- `src/routes/_authenticated/priorities.tsx` — adopt `ListItem`, reorder-mode toggle, FAB, ConfirmDialog.
- `src/routes/_authenticated/expenses.tsx` — adopt `ListItem`, move category to kebab, mobile stats stack.
- `src/routes/_authenticated/pawn.tsx` — adopt `ListItem`, status into kebab.
- `src/components/task-list.tsx` — adopt `ListItem`, drop dup checkbox.
- `src/routes/_authenticated/index.tsx` — Today: one "right now" hero card, snap-x summary carousel on mobile.
- `src/routes/_authenticated/assistant.tsx` — `h-dvh`, sticky composer, stop button, auto-grow textarea.

### Untouched
- All `src/lib/data.functions.ts` server fns, recurrence logic, hooks (`useReminders`), database schema, supabase integration files.

## Out of scope

- No new fields, no new server endpoints.
- No theme/visual rebrand — keeps the warm-paper aesthetic.
- No PWA install, push notifications, or offline.
- No new routes; bottom nav links to existing ones.
- Per-section deep filters beyond what already exists.

## Verification

- Switch preview viewport to mobile, walk each route: create, toggle, edit (kebab), delete (AlertDialog), bulk select via long-press, filter via Sheet, reorder Priorities, send message in Assistant.
- Switch to desktop, confirm layouts collapse back to inline toolbar + visible sidebar.
- Spot-check tab order and visible focus on Priorities and Expenses.
- Lighthouse a11y pass should show no contrast or tap-target regressions.
