## Goal

Make Google sign-in reliably land users on `/today`, fix broken canonical/OG URLs across the marketing routes, and align auth wiring with TanStack Start + Lovable Cloud best practices before publish.

## Findings

1. **Google sign-in "doesn't log in" symptom** — The OAuth call itself succeeds (auth logs show a 200 `/token` exchange via `provider: google` at 03:15:30Z), but `src/routes/auth.tsx` only checks for an existing session inside a one-shot `useEffect(getSession)`. After the broker popup sets the session in the iframe, nothing re-runs, so the page sits on `/auth` until a manual refresh. Same gap exists for password sign-in race conditions.

2. **No root-level auth listener** — `src/routes/__root.tsx` never subscribes to `supabase.auth.onAuthStateChange`. The Lovable/TanStack Supabase guide requires a single root subscriber that filters to `SIGNED_IN | SIGNED_OUT | USER_UPDATED` and calls `router.invalidate()` + `queryClient.invalidateQueries()` (skipping invalidate on SIGNED_OUT). The current sign-out listener inside `_authenticated/route.tsx` is a duplicate that only handles one event and competes with the gate.

3. **Wrong public hostname in metadata** — `__root.tsx` and `routes/index.tsx` hard-code `happy-life-manager.lovable.app` for canonical, `og:url`, JSON-LD, and twitter/og images. The real published URL is `planit-me.lovable.app`. This breaks share previews and SEO canonicalization.

4. **Auth page ignores redirect-back** — `signIn` and `signUp` hardcode `navigate({ to: "/today" })`. TanStack guidance is to honor a `redirect` search param so deep links into protected routes resume after sign-in.

5. **`emailRedirectTo` uses `window.location.origin`** — fine in production, but on the editor preview origin this bounces users to the iframe shell. Use the canonical published origin when available, fall back to `window.location.origin`.

6. **Sign-out hygiene missing** — `app-sidebar.tsx` (and other sign-out call sites) likely call `supabase.auth.signOut()` directly without `queryClient.cancelQueries()` + `clear()` first, causing 401 toast storms after sign-out. Will audit and wrap in a shared `handleSignOut()` helper.

7. **`_authenticated/route.tsx` is supposed to be integration-managed** — current file adds dashboard prefetch, sidebar shell, reminders, AI bubble, header. That extra UI is correct but the auth gate + onAuthStateChange duplication should be removed; the `beforeLoad` `getUser()` call stays (it's the managed shape).

8. **Public route audit** — confirmed no public route loader calls a `requireSupabaseAuth` server fn. `seedInitial` runs from the authenticated layout effect, which is correct.

## Changes

### Auth flow

- **`src/routes/auth.tsx`**
  - Replace single `getSession()` effect with `supabase.auth.onAuthStateChange` subscription that navigates on `SIGNED_IN`.
  - Read `redirect` from `Route.useSearch()` (validated via `zod`), default `/today`, and navigate there after both Google + password sign-in.
  - Add `validateSearch` for the `redirect` param on the route.
  - Compute `emailRedirectTo` from `window.location.origin` but prefer `import.meta.env.VITE_SITE_URL` when set.
  - Keep the `lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin })` call exactly as required by the broker; do not add iframe detection or alt routes.

- **`src/routes/__root.tsx`**
  - Inside `RootComponent`, add a single `useEffect` that subscribes to `supabase.auth.onAuthStateChange`, filters to identity events, calls `router.invalidate()`, and calls `queryClient.invalidateQueries()` only when the event isn't `SIGNED_OUT`. Unsubscribe on cleanup.

- **`src/routes/_authenticated/route.tsx`**
  - Remove the local `onAuthStateChange` sign-out listener (root handles it via invalidate → gate redirect).
  - Keep `beforeLoad` `getUser()` gate, dashboard query, reminders, sidebar shell, AI bubble — all unchanged.

- **Sign-out helper**
  - Add `src/lib/auth.ts` exporting `signOutAndRedirect(router, queryClient)` that runs `cancelQueries → clear → signOut → navigate({ to: "/auth", replace: true })`.
  - Update every sign-out call site (`src/components/app-sidebar.tsx`, settings, anywhere else found via `rg "auth.signOut"`) to use it.

### URLs / SEO

- Add `src/lib/site.ts` exporting `SITE_URL = "https://planit-me.lovable.app"` (single source of truth).
- Update `__root.tsx` JSON-LD `url`/`logo` and any default `og:image` host to `SITE_URL`.
- Sweep every route file under `src/routes/` and replace `happy-life-manager.lovable.app` references in `canonical`, `og:url`, `og:image`, `twitter:image` with `SITE_URL`-based URLs. Drop the default `og:image` from the root `head()` so leaf routes own their share images (per TanStack route guidance).
- Verify each marketing route (`index`, `about`, `features`, `pricing`, `changelog`, `contact`, `legal.*`) has a unique title, description, og:title/description, and canonical.

### Production polish

- `npm`/`bunx` typecheck + build (harness runs it) — fix any fallout.
- Confirm `_authenticated/admin*` routes are only reachable when `has_role('admin')` — the SQL gate already protects via `admin_*` functions; add a client-side `useIsAdmin` redirect to `/today` on the `admin` layout for nicer UX (already present per file list; verify).
- Verify `AiBubbleSlot`, `BottomNav`, `TrialBanner` render only inside `_authenticated` (they already do).

## Verification

1. Drive Playwright against `http://localhost:8080`: load `/auth`, restore the pre-minted Supabase session into localStorage, navigate to `/today`, screenshot to confirm the authenticated shell renders.
2. Visit `/`, `/pricing`, `/about` and grep returned HTML for `happy-life-manager` → expect zero matches; expect `planit-me.lovable.app` in canonical/og tags.
3. Sign-out flow: from `/today`, click Sign out → expect navigation to `/auth` with no 401 toasts in console.
4. Re-run the build (harness) and confirm zero TypeScript / route errors.

## Out of scope

- ElevenLabs agent webhook contract changes (already implemented in prior turn).
- Vault feature changes (already implemented).
- Stripe/payment wiring.
- Custom domain setup.
