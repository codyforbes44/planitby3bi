## Goal

1. Add a "Grocery List" — a smart single list optimized for shop-in-store use — as a top-level nav item.
2. Let the user create / rename / delete / reorder their task-area categories (today's hardcoded House, Business, To-do live there), and have the sidebar + bottom nav follow those edits.
3. Refactor everything to a production-ready, mobile-first shape.

## Data model (one migration)

**`grocery_items`** — single live list per user.
- Fields: `name`, `qty numeric default 1`, `unit text` (ea/lb/oz/gal/pk…), `category text` (Produce, Dairy, Meat, Pantry, Frozen, Bakery, Beverages, Household, Other), `note text`, `aisle text`, `est_price numeric`, `checked bool default false`, `checked_at timestamptz`, `position int`, standard `user_id / created_at / updated_at`.
- RLS scoped to `auth.uid()`, full GRANTs to `authenticated` + `service_role`, `updated_at` trigger.

**`task_areas`** — user-defined nav categories for the existing `tasks` table.
- Fields: `slug text` (unique per user), `name`, `icon text` (lucide name), `color text` (token name), `position int`, `archived bool default false`, timestamps.
- RLS + GRANTs + trigger as above.
- Seed three rows per existing user via the migration: `{house, Hammer}`, `{business, Briefcase}`, `{todo, ListChecks}` so current data keeps working. Also update `seed_initial_data()` to add these for new users.
- `tasks.area` stays a free text column referencing `task_areas.slug` (no FK so renames are cheap; we update both sides in one server-fn).

## Server functions (`src/lib/data.functions.ts`)

Grocery: `listGrocery`, `addGroceryItem`, `updateGroceryItem`, `toggleGroceryItem`, `clearCheckedGrocery`, `reorderGrocery`, `recentGroceryNames` (distinct unchecked + recently checked for autocomplete).

Areas: `listAreas`, `createArea`, `renameArea` (updates `task_areas.slug` + `task_areas.name` and rewrites `tasks.area` from old→new slug in a single transaction via RPC), `deleteArea` (requires `mode: 'reassign'|'delete-tasks'` + optional target slug), `reorderAreas`, `archiveArea`.

All use `requireSupabaseAuth`. Slugs are lowercased/kebabed server-side; uniqueness enforced.

## Routes

- **New** `src/routes/_authenticated/grocery.tsx` — Grocery page.
- **New dynamic** `src/routes/_authenticated/area.$slug.tsx` — renders existing `<TaskList area={slug} />` inside `<PageShell>` titled from `task_areas`. 404 → `notFoundComponent` redirect to `/`.
- **Remove** the hardcoded `house.tsx`, `business.tsx`, `todo.tsx` route files (their behavior is identical to `/area/$slug`); add redirect leaves so existing URLs (`/house`, `/business`, `/todo`) `throw redirect({ to: '/area/$slug', params })` for backwards-compat.
- **New** `src/routes/_authenticated/areas.tsx` — "Manage categories" screen: drag-reorder, rename inline, add (name + icon picker + color), archive, delete with reassign dialog.

All route loaders use the standard TanStack-Query `ensureQueryData` + `useSuspenseQuery` pattern, with `errorComponent` + `notFoundComponent`.

## Grocery page UX (smart single list, mobile-first)

- **Quick-add bar** at top (sticky on mobile, autofocus on desktop): text input → on Enter creates item; parses inline shorthand `"2 lb chicken"` into qty/unit/name. Chip menu next to it for category override. Recent-items dropdown from `recentGroceryNames` for one-tap re-add.
- **Two tabs**: *Shopping* (default) and *Editing*.
  - Shopping: items grouped by `category` in store-route order (Produce → Bakery → Dairy → Meat → Frozen → Pantry → Beverages → Household → Other). Big tap targets, swipe-left to delete, tap row to check. Checked items collapse to a "Got it (N)" group at bottom. Running total of `est_price`.
  - Editing: flat virtualized list, inline edit qty/unit/category/aisle/price/note, drag-reorder within category.
- **Toolbar**: filter (All / Unchecked / Checked), category multi-filter, "Clear checked" (confirm dialog), Export (CSV) via existing `export-menu` pattern.
- **Empty state** uses existing `<EmptyState>`; long lists go through `<VirtualList>`.
- **Reminders integration**: `useReminders` already keys off settings/sections — add a `grocery` section so users can toggle it in `/settings`.

## Navigation refactor

- `AppSidebar`: keep fixed core items (Today, Calendar, Priorities, Expenses, Pawn, Grocery, History, Assistant, Settings). Add a collapsible **"Categories"** group rendered from `listAreas`, each as `<Link to="/area/$slug" params={{ slug }}>` with its chosen lucide icon. Footer of the group: "+ Manage" → `/areas`.
- `BottomNav` (5 slots, mobile): Today · Calendar · Grocery · Priorities · More. "More" opens a sheet listing Expenses, Pawn, History, Assistant, Settings, and the user's areas.
- Sidebar and bottom-nav both read areas via the shared TanStack-Query key `['areas']` so renames/adds appear instantly.
- Settings page gets a new "Categories" link card that deep-links to `/areas`.

## Production-readiness pass

- Every new route: `head()` metadata, `errorComponent`, `notFoundComponent`.
- All Supabase access via `createServerFn` + `requireSupabaseAuth`; no client-side queries added.
- All lists virtualized; row components `memo`'d; mutations use optimistic Query updates and invalidate `['grocery']` / `['areas']` / `['tasks', slug]`.
- Reminder settings extended for the grocery section; defaults set in `DEFAULT_SETTINGS`.
- A11y: labels on icon-only buttons, `aria-current` on active nav, focus-visible rings, 44px tap targets on mobile.

## Out of scope

Recipe import, barcode scan, store-route auto-learning, multi-list support, multi-user shared lists, drag-and-drop between areas, icon upload (icon picker is a fixed lucide subset).
