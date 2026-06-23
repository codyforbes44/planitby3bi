
## What's already confirmed (no code changes needed)

- **Auth → `/today` redirect**: working end-to-end.
  - `/auth` validates `?redirect=` with the hardened `safeRedirect()` helper (external URLs, `//evil.com`, CRLF, and `/auth` self-loops all fall back to `/today`).
  - Password sign-in, sign-up, and Google OAuth all `navigate({ to: target, replace: true })` on success.
  - A page-level `onAuthStateChange` on `/auth` also pushes the user to `/today` the moment `SIGNED_IN` fires (covers the broker popup case).
  - The root `__root.tsx` subscriber invalidates router + query cache on identity events, and `_authenticated/route.tsx` re-gates with `getUser()` and redirects to `/auth` when unauthenticated.

- **Admin = codyforbes@gmail.com**: confirmed in the database.
  - Trigger `grant_admin_on_signup` auto-grants the `admin` role on signup for `codyforbes@gmail.com`.
  - DB check returned `is_admin: true` for that user.
  - `/admin/*` is gated by `useIsAdmin()` (server-side `has_role` check); every admin RPC re-checks `has_role(auth.uid(), 'admin')` server-side; `admin_audit_log` records every privileged action; `/admin` pages set `noindex`.

## Production audit — targeted fixes only

Scope: mobile-first polish and a few hardening passes. No feature changes, no schema changes.

### 1. Mobile-first verification pass (no code changes unless a defect is found)
Walk every authed route at 375×812 (iPhone SE) and 414×896 (iPhone 14 Pro) via Playwright:
`/today`, `/calendar`, `/priorities`, `/expenses`, `/pawn`, `/grocery`, `/history`, `/areas`, `/area/$slug`, `/house`, `/business`, `/todo`, `/vault`, `/billing`, `/settings`, `/admin/*`.
Capture screenshots, verify:
- No horizontal scroll, no clipped controls.
- Bottom nav + AI bubble don't overlap primary CTAs (respect `env(safe-area-inset-bottom)`).
- Tap targets ≥ 44×44 on key actions (add task, complete, delete).
- Sidebar `Sheet` opens correctly on mobile; trigger reachable in `AppHeader`.
- Modals/`Drawer`s scroll inside the viewport, never trap focus off-screen.

Only patch screens that visibly fail one of those checks.

### 2. AI bubble polish
- Confirm bubble sits above `BottomNav` on mobile and clears the iOS home-indicator inset.
- Confirm `getUserMedia` failure shows a clear toast (already wired) and bubble returns to idle.
- Hide bubble on `/auth` (already done via `AiBubbleSlot`).

### 3. SEO / share metadata sanity
- Re-verify every public route (`/`, `/about`, `/features`, `/pricing`, `/contact`, `/changelog`, `/legal/*`) has unique `title`, `description`, `og:*`, canonical pointing at `https://planit-me.lovable.app`.
- `/auth` and `/admin/*` keep `robots: noindex`.
- `sitemap.xml` and `robots.txt` use the correct host (already fixed last turn — re-verify).

### 4. Auth UX hardening (small)
- `/auth`: surface a "Forgot password?" link calling `supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/reset-password' })` and add a minimal `/reset-password` public route that handles the `type=recovery` flow with `supabase.auth.updateUser({ password })`. This is required for production password support; without it password-reset emails dead-end at the home page.
- Confirm the existing `signOutAndRedirect` is used everywhere a sign-out button exists (sidebar + settings).

### 5. Production sanity
- Run the Supabase linter; address any new ERROR-level finding only.
- Confirm `attachSupabaseAuth` is registered in `src/start.ts` (required for `requireSupabaseAuth` server fns).
- Spot-check console for runtime errors on each route after the mobile pass.

## Out of scope

- No new features, tables, columns, or business logic.
- No visual redesign — only fixes for screens that demonstrably break on mobile.
- No edge-function or webhook changes.

## Deliverables

- A short before/after report with mobile screenshots per route.
- Targeted patches only where a route failed the mobile pass.
- New `/reset-password` route + "Forgot password?" link on `/auth`.
- Confirmation that `auth → /today` and admin gating are unchanged and still pass.
