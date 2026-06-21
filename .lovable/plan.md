# Admin, Email & SEO/Imagery — plan

Three workstreams. I'd ship them in this order so each unblocks the next.

## 1. Admin role + admin management

plan.It currently has no admin system. I'll add one and grant it to `codyforbes@gmail.com`.

**Schema (one migration)**
- `app_role` enum: `admin`, `moderator`, `user`.
- `user_roles(user_id, role)` table with RLS + `service_role` grant.
- `public.has_role(_user_id, _role)` SECURITY DEFINER helper (so policies don't recurse).
- Seed: insert `('admin')` for the user whose `auth.users.email = 'codyforbes@gmail.com'` (no-op if the account doesn't exist yet; I'll also add a one-time trigger so that email auto-gets `admin` on first sign-up).

**Routes (under `_authenticated/_admin/`)**
A pathless `_admin` layout `beforeLoad` calls `has_role(uid,'admin')` via a server fn and redirects to `/today` otherwise.

- `/admin` — overview: counts of users, active subs by plan, trial-ending soon, contact messages, recent signups.
- `/admin/users` — list (email, plan, status, trial end, role, family). Actions: grant/revoke admin, end trial early, force-expire subscription, sign user out.
- `/admin/subscriptions` — filter by plan/status, manual override of plan/status/trial_ends_at, view family rollup.
- `/admin/families` — list families, owner, seats used, members; revoke seat.
- `/admin/invitations` — pending family invites, revoke.
- `/admin/messages` — `contact_messages` inbox; mark resolved (adds a `resolved_at` column).
- `/admin/audit` — new `admin_audit_log` table; every admin mutation writes a row.

**Server functions** (`src/lib/admin.functions.ts`) — all wrapped in `requireSupabaseAuth` + `has_role` check, all log to audit table. `src/hooks/use-is-admin.ts` for UI.

**Nav** — show an "Admin" link in `AppSidebar` only when `has_role` is true.

---

## 2. Email fulfillment via Resend

You named Resend explicitly, so I'll skip Lovable Emails and use the Resend connector. **I need two things from you before this can be wired:**

1. Confirm "yes, use Resend" so I can request the connector.
2. After confirmation, I'll trigger the Resend connector flow; you'll pick (or paste) your Resend API key in the popup. You'll also need a verified sending domain in Resend (`hello@planit.me` or `notify.planit.me` — your call).

**Sender identity**: `plan.It <hello@planit.me>` (Reply-To same). Footer with unsubscribe link for non-critical mails.

**Events to send** (every user-facing action, all user types):

| # | Event | Recipient | Critical? |
|---|---|---|---|
| 1 | Account created / welcome | new user | yes |
| 2 | Email verification (if email/password) | new user | yes |
| 3 | Password reset request | user | yes |
| 4 | Password changed confirmation | user | yes |
| 5 | Sign-in from new device (best-effort) | user | yes |
| 6 | Trial started | new user | yes |
| 7 | Trial ending in 3 days | user | yes |
| 8 | Trial ended → moved to Free | user | yes |
| 9 | Subscription started (Pro / Family) | user | yes |
| 10 | Subscription renewed | user | receipt |
| 11 | Payment failed | user | yes |
| 12 | Subscription cancelled | user | yes |
| 13 | Subscription expired | user | yes |
| 14 | Family invitation sent | invitee | yes |
| 15 | Family invitation accepted | owner | yes |
| 16 | Family seat revoked | revoked member | yes |
| 17 | Member left family | owner | yes |
| 18 | Contact-form submission ack | submitter | yes |
| 19 | Contact-form notification | admin (`codyforbes@gmail.com`) | yes |
| 20 | Weekly digest (opt-in, off by default) | user | opt-in |

**Implementation**
- `src/lib/email/send.server.ts` — single `sendEmail({ template, to, data, idempotencyKey })` that POSTs to `https://connector-gateway.lovable.dev/resend/emails` with `Authorization: Bearer LOVABLE_API_KEY` + `X-Connection-Api-Key: RESEND_API_KEY`. Returns provider id, logs failures.
- `src/lib/email/templates/*.tsx` — React Email components for every event above, sharing a `<BrandLayout>` with plan.It header, brand colors from `src/styles.css`, and a CAN-SPAM footer.
- New table `email_log(id, user_id, template, recipient, provider_id, status, error, sent_at, idempotency_key)` with unique idempotency_key so retries don't duplicate.
- Triggers: emails 6/14–17 fire from the existing server functions (`accept_family_invitation`, etc.) — I'll add `after` hooks. 7/8/10–13 fire from a pg_cron job (`/api/public/cron/email-jobs`) protected by a `CRON_SECRET`. 1–5 fire from a new Supabase Auth webhook route at `/api/public/webhooks/auth`.
- Public preferences page `/settings/email` — opt out of non-critical emails (writes to `email_preferences`).

---

## 3. SEO + imagery pass

**Per-route head metadata audit** — every public route already has `title/description/og:*` (we set this up earlier), but I'll add what's missing:
- `canonical` link per route (relative paths since no custom domain yet).
- `og:image` + `twitter:image` per route (1200×630).
- `twitter:card = summary_large_image` site-wide via `__root.tsx`.
- JSON-LD: `Organization` on `/`, `SoftwareApplication` on `/features`, `Product` + `Offer` on `/pricing`, `FAQPage` on `/pricing` FAQs, `ContactPage` on `/contact`, `WebPage` + `lastReviewed` on legal pages.
- `public/robots.txt` — allow all, exclude `/_authenticated/*`, `/invite/*`, `/api/*`; sitemap reference left as TODO until custom domain.
- `public/sitemap.xml` — every public route, with `BASE_URL=""` placeholder.

**Image assets needed** (I'll generate with imagegen):
- Favicon set: `favicon.ico`, `favicon.svg`, `apple-touch-icon.png` (180×180), `icon-192.png`, `icon-512.png`, `manifest.webmanifest` with theme color.
- OG/Twitter card (1200×630): one default + per-route variants for `/`, `/features`, `/pricing`, `/about`, `/contact`, `/changelog`, and a single shared one for `/legal/*`.
- Marketing imagery:
  - Home hero (responsive 1× / 2×, AVIF + WebP fallback).
  - Three feature illustrations on `/features`.
  - "Calm dashboard" screenshot mock on `/`.
  - About page portrait/illustration.
- All `<img>` get explicit `width`/`height`, `loading="lazy"` except above-fold hero, descriptive `alt`.

**Responsive UX checks**
- Audit current marketing pages at 360 / 768 / 1280 breakpoints; fix any clipping, type-scale, or tap-target issues found.
- Add `prefers-reduced-motion` guards on any hero animations.
- Run the SEO scanner at the end and fix anything it flags.

---

## What I need from you to start

1. **OK to make `codyforbes@gmail.com` an admin and build the admin dashboard above?** (no extra input needed — just confirm)
2. **Confirm Resend** — once you say go, I'll trigger the connector popup so you can paste your Resend API key. Also confirm sending domain (`hello@planit.me` vs `notify.planit.me`) and whether your Resend account already has a verified domain.
3. **Image direction** — current site is calm/serif/neutral. Stick with that for hero/OG/feature art (warm minimal, off-white, charcoal type, single accent), or change?

Once you confirm 1, I'll ship the admin work immediately. 2 and 3 unblock the rest.