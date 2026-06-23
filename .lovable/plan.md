## What "CMS best practices" means here

plan.It isn't a traditional CMS, but three surfaces benefit from CMS-grade discipline:

1. **User content** (priorities, expenses, tasks, grocery, pawn, vault, calendar) — treat each list as a content collection with consistent CRUD, drafts, undo, search, archive, and optimistic updates.
2. **Marketing & legal pages** — treat as a static content collection with shared metadata, OG, JSON-LD, and a single source of truth for copy + changelog.
3. **Admin console** — treat as a moderation/operations CMS with filters, pagination, bulk actions, exports, and audit visibility.

Findings below are based on reading `src/routes/`, `src/lib/data.functions.ts`, `src/components/`, `public/robots.txt`, `public/sitemap.xml`, and `__root.tsx`.

---

## Tier 1 — High impact, low risk (do first)

### 1. Shared content schema for marketing/legal/changelog
Today every marketing route hand-writes `head()` meta and hard-codes `https://planit-me.lovable.app/...` URLs (see `src/routes/changelog.tsx`, `index.tsx`, `legal.*`). That drifts and breaks on custom domains.

- Add `src/lib/seo.ts` exporting `pageMeta({ title, description, path, image? })` that derives canonical/og:url from `SITE_URL` (already in `src/lib/site.ts`).
- Replace per-route `meta`/`links` arrays with one `pageMeta(...)` call in every file in `src/routes/*.tsx`.
- Move the OG default image to `src/lib/site.ts` so a single change re-skins every share card.

### 2. Changelog as data, not JSX
`src/routes/changelog.tsx` hard-codes entries inline. Promote to a content collection:

- `src/content/changelog.ts` exports `entries: ChangelogEntry[]` (date, version, title, items, tag).
- Render with map + filter (filter by tag: Feature / Fix / Security).
- Generate an RSS feed at `src/routes/api/public/changelog.xml.ts` and link `<link rel="alternate" type="application/rss+xml">` from `__root.tsx`. Standard expectation for a published changelog.

### 3. Per-route og:image
Root `__root.tsx` sets a default `og:image`. Per-route `meta` adds another — TanStack concatenates, so root wins on some scrapers. Per the `tanstack-route-architecture` guidance: **leaf routes own og:image; root must not.**

- Remove `og:image`, `og:image:width`, `og:image:height`, `twitter:image` from `__root.tsx`.
- Keep them in each leaf via `pageMeta` (Tier 1.1).

### 4. Sitemap + robots from one source
`public/sitemap.xml` is a static file that will go stale every time a route is added.

- Generate at `src/routes/api/public/sitemap.xml.ts` from a route manifest in `src/lib/seo.ts` (same list `pageMeta` consumes).
- Robots stays static but reference the dynamic sitemap URL.

---

## Tier 2 — User-content CMS patterns

### 5. Optimistic updates + undo on all destructive actions
`expenses.tsx`, `priorities.tsx`, `pawn.tsx` use `useMutation` + `invalidateQueries` (refetch flicker). Best-in-class CRUD uses optimistic cache writes and a 5-second "Undo" toast.

- Add `src/lib/optimistic.ts` helpers: `optimisticDelete(queryKey, predicate)`, `optimisticUpsert(queryKey, item)`.
- In each list page, replace direct mutations with the helpers + a `sonner` action toast (`toast("Deleted", { action: { label: "Undo", onClick: ... } })`).
- Server fns gain a `restoreExpense`/`restoreTask` to support undo.

### 6. Soft-delete + Trash view across all collections
Expenses already has `archived_at`. Generalize:

- Migration: add `deleted_at TIMESTAMPTZ` to `tasks`, `priorities`, `pawn_items`, `grocery_items`, `vault_notes`. Index `(user_id, deleted_at)`.
- `delete*` server fns set `deleted_at`; add `purgeDeleted` server fn (admin cron) to hard-delete after 30 days.
- New `src/routes/_authenticated/trash.tsx` listing soft-deleted items across collections with Restore / Delete-forever.

### 7. Drafts + autosave on long forms
The expense dialog and any future long-form (vault notes) lose work on accidental close.

- `useAutosaveDraft(key, value)` in `src/hooks/use-autosave-draft.ts` — debounced `localStorage` write keyed by collection+id.
- On dialog open, hydrate from draft and show "Restore draft?" banner.

### 8. Cross-collection search
Each list filters in isolation. A global ⌘K palette is the CMS equivalent of "search all content".

- `src/components/command-palette.tsx` using `cmdk` (already a shadcn pattern). Registers actions: "Go to…", "Add task", "Add expense", and a search box that hits a new `searchAll` server fn (one query unioning tasks/expenses/priorities/notes with `ilike`).
- Mount in `_authenticated/route.tsx`; bind `mod+k`.

### 9. Bulk actions consistency
`BulkBar` exists for expenses but bulk-edit (set category, mark paid, archive) is missing. Add: bulk-set category on expenses, bulk-complete on tasks, bulk-archive on priorities.

### 10. Recurring-expense generator on a schedule, not on toggle
Currently `togglePaid` inserts the next occurrence inline (recently added). Edge case: if a user never marks paid, no future row exists, so reminders/calendar miss it.

- Add `rolloverRecurring` server fn that, for each user, ensures the next 1–2 occurrences exist for every recurring expense with no future unpaid sibling.
- Schedule via `pg_cron` daily, hit `/api/public/cron/rollover-expenses` with a shared-secret header. Use `/api/public/*` route per the public-API guidance.

---

## Tier 3 — Admin / moderation polish

### 11. Server-side pagination, sort, filter on `admin.users`
`admin.users.tsx` requests `limit: 200` and search filters in SQL but plan/status filters happen client-side (or not at all). For a real admin surface:

- Extend `listAdminUsers` with `{ limit, offset, plan?, status?, sortBy, sortDir }`.
- Add column-header sort + pagination control. Use TanStack Table for consistency with future admin lists.

### 12. CSV export on admin lists
Users, families, audit, messages — each gets an "Export CSV" button calling a new `exportAdmin{Collection}` server fn that streams CSV via a `/api/public/admin/...` server route gated by `requireSupabaseAuth` + `has_role('admin')`.

### 13. Audit-log filtering + diff view
`admin.audit.tsx` is a flat list. Add: action-type filter, actor email filter, date range, and a side-panel showing the `details` JSON pretty-printed (the data already exists).

### 14. Inline contact-message reply
`admin.messages.tsx` only toggles resolved. Add a "Reply via email" `mailto:` link prefilled with subject `Re: ${subject}` and quoted body — minimum-viable response loop without building an inbox.

---

## Tier 4 — Foundations

### 15. Route-level head metadata audit
Several `_authenticated` routes (`today`, `priorities`, `calendar`, `vault`, etc.) lack `head()` entirely. Even though they're noindex, the document title affects browser tabs and history. Add `pageMeta(...)` to every route file via the helper from Tier 1.1.

### 16. Content-collection types in one place
Today `Recurrence`, `Category`, area slugs, plan IDs live in scattered files. Consolidate enums/literal unions in `src/lib/content-types.ts` so the marketing site, app, and admin all reference the same source. Reduces drift when adding a new category.

### 17. Activity log for the user (not just admin)
A per-user `activity_events` table (created/updated/deleted on user content) powers a "Recent activity" view — a feature users expect from any CMS-like tool. Insert via DB triggers on tasks/expenses/priorities. Surface in `_authenticated/history.tsx` (already exists but currently scoped to other history).

---

## Suggested implementation order

1. Tier 1 (1–4) — one PR, mostly mechanical, eliminates SEO/metadata drift.
2. Tier 2.5 (#5 + #6) — undo + soft-delete in one pass, since they share infra.
3. Tier 2.8 (#8) — command palette is the highest-value UX upgrade.
4. Tier 3 — admin polish in a single pass.
5. Tier 4 + remaining Tier 2 — as capacity allows.

## Out of scope

- Headless CMS integration (Contentful/Sanity) — overkill for current content volume; Tier 1.2 covers the same need at a fraction of the complexity.
- Multi-language i18n.
- Rich-text editing in vault notes (separate feature request).
- Workflow/approval queues (no team-content surfaces yet).

Approve and I'll start with Tier 1 (shared SEO helper, changelog-as-data, og:image fix, dynamic sitemap) in one batch.
