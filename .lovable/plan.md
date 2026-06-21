
# Monetize plan.It + Public Marketing Site

Convert plan.It from an auth-only app into a public product with a paid model.

## 1. Membership model

Three tiers, billed via Lovable's built-in Stripe payments.

| Tier | Price (placeholder) | Includes |
|---|---|---|
| **Free** | $0 | Read-only after trial: Today view, up to 25 tasks, 1 category, 7-day history. No grocery, no AI, no reminders, no exports. |
| **Pro** | $6/mo or $48/yr | Unlimited tasks/categories, full Calendar + unlimited history, Grocery list with price tracking, AI Assistant, reminders, CSV/PDF export, priority support. |
| **Family** | $10/mo or $80/yr | Everything in Pro + up to 5 seats, shared categories, shared grocery list, per-seat task assignment. |

Every new account gets a **14-day full-access trial** (Pro features unlocked) starting at signup. After day 14 the app enters a paywall state — read-only access plus an upgrade prompt — until the user subscribes or cancels.

Family seat invitations and shared-list realtime are intentionally minimal in v1: invite by email, accept link sets `family_id` on the invitee's `subscriptions` row; shared resources use `family_id` instead of `user_id` on the row. (If you want full multi-user shared-lists infrastructure that's a separate, larger plan — flag if you want it expanded.)

## 2. Public marketing site

Move the current authed home (`_authenticated/index.tsx` = Today) to `/today` and add a public site:

- `/` — Homepage. Hero, problem→solution narrative, feature grid (Today, Calendar, Grocery, Priorities, Expenses, Pawn, AI Assistant), social-proof strip, pricing teaser, FAQ, CTA. Real screenshots from the app (captured into `src/assets/`).
- `/features` — Long-form feature breakdown, anchored sections per module with imagery.
- `/pricing` — Side-by-side tier comparison table, monthly/annual toggle, trial badge, FAQ on billing/cancellation/refund.
- `/about` — Brief origin story + values (placeholder copy with TODO markers).
- `/contact` — Contact form (writes to `contact_messages` table) + support email.
- `/changelog` — Static MDX-free list for now; later replace with CMS.
- Legal: `/legal/terms`, `/legal/privacy`, `/legal/cookies`, `/legal/refund`, `/legal/acceptable-use`, `/legal/dpa`.

All public routes share a new `<MarketingLayout>` (sticky top nav with logo, Features, Pricing, About, Sign in, Get started CTA) and `<MarketingFooter>` (product links, company, legal cluster, social, copyright, small "© plan.It • Made with care" line). Footer legal cluster links to all six legal pages and a "Manage cookies" trigger.

Every public route gets proper `head()` metadata (unique title, description, og:title, og:description, og:type, twitter:card, twitter:title, twitter:description). Homepage og:image is a generated hero shot.

## 3. Legal page templates

Generated placeholder content (clearly marked as templates, not legal advice) with `[COMPANY NAME]`, `[JURISDICTION]`, `[CONTACT EMAIL]`, `[EFFECTIVE DATE]` tokens at the top of each file and a yellow "Replace placeholders before launch" banner shown only in non-production builds.

- **Terms of Service** — accounts, acceptable use, subscriptions/billing, auto-renewal, cancellation, refunds, IP, disclaimers, liability, termination, governing law.
- **Privacy Policy** — data we collect (account, usage, billing via Stripe), purposes, retention, subprocessors (Lovable Cloud, Stripe, Resend), cookies summary, user rights (access/delete/export), children's data, contact.
- **Cookies Policy** — essential vs analytics; how to opt out.
- **Refund Policy** — 14-day trial, post-trial no-prorated-refund default, exceptions.
- **Acceptable Use** — no abuse/automation/illegal content.
- **DPA** — for Family/business users; placeholder SCC reference.

## 4. Paywall enforcement

A shared `useEntitlements()` hook reads `subscriptions` row for the current user and returns `{ plan: 'free'|'pro'|'family', status: 'trialing'|'active'|'past_due'|'canceled'|'expired', trialEndsAt, seats, gates: { grocery: bool, ai: bool, reminders: bool, calendarHistory: bool, exports: bool, unlimitedTasks: bool, unlimitedCategories: bool } }`.

Gating points:
- **Soft gates** (in-page upgrade card with feature preview): `/grocery`, `/assistant`, `/calendar` history beyond 7d, `/history`, `/settings` reminders section, export menu.
- **Hard gates** (full-page paywall with Upgrade CTA + "Continue in read-only" link): once trial expires AND plan === free, any write mutation in tasks/priorities/expenses/pawn is rejected client-side and a `<PaywallBanner>` mounts in `_authenticated/route.tsx`.
- Pro/Family users see no gates; trialing users see a slim countdown banner ("12 days left in your trial — see plans").

## 5. Database

New migration creates four tables, each with grants + RLS + `updated_at` trigger:

- `subscriptions` — `user_id` (unique), `plan` ('free'|'pro'|'family'), `status`, `trial_ends_at`, `current_period_end`, `cancel_at_period_end`, `stripe_customer_id`, `stripe_subscription_id`, `family_id` (nullable), `seat_role` ('owner'|'member').
- `families` — `id`, `owner_id`, `name`, `seat_limit` default 5.
- `family_invitations` — `family_id`, `email`, `token`, `expires_at`, `accepted_at`.
- `contact_messages` — `name`, `email`, `subject`, `body`, `created_at`.

A `seed_initial_data` change inserts a default `subscriptions` row with `plan='free'`, `status='trialing'`, `trial_ends_at=now()+14d` on first run for each new user.

Helper SQL function `public.current_entitlements()` (SECURITY DEFINER) returns the effective plan considering trial state and family membership; server functions use it to keep gating consistent.

## 6. Payments wiring

Run `recommend_payment_provider` → `enable_stripe_payments` (chosen by user). After enable:
- `batch_create_product` for the four prices: pro_monthly, pro_yearly, family_monthly, family_yearly, each with tax code `txcd_10000000` (digital services placeholder; refine per Stripe Tax codes).
- `createCheckoutSession` server fn (auth-required) that creates a Stripe Checkout subscription for the chosen price and returns the URL.
- `createBillingPortalSession` server fn for self-serve cancel/update.
- Stripe webhook at `src/routes/api/public/webhooks/stripe.ts` verifying signature, then upserting `subscriptions` rows on `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.
- `/billing` page under `_authenticated` showing current plan, trial countdown, "Manage billing" (portal link), and downgrade/cancel info.

## 7. Auth + onboarding

- `/auth` already exists; update copy to "Start your 14-day free trial — no credit card."
- After first successful signup, redirect to `/today?onboarding=1` which shows a 3-step inline tour, not a modal.
- "Upgrade" buttons throughout the app deep-link to `/pricing?from=<source>` for attribution.

## 8. Technical notes

- Public routes are top-level under `src/routes/` (e.g. `index.tsx`, `pricing.tsx`, `legal.terms.tsx`). The authed app stays under `_authenticated/`. The current `_authenticated/index.tsx` becomes `_authenticated/today.tsx`; sidebar/bottom-nav "Today" links update to `/today`.
- All marketing components live in `src/components/marketing/` (Hero, FeatureGrid, PricingTable, FAQ, MarketingFooter, MarketingNav, LogoCloud).
- Pricing data is a single source of truth in `src/lib/plans.ts` consumed by `/pricing`, the in-app upgrade modal, and the Checkout server fn.
- `useEntitlements()` uses TanStack Query with key `['entitlements', userId]`; invalidated on auth change and on webhook-driven refreshes (poll fallback every 60s while a session is active).
- Add `attachSupabaseAuth` already exists; no middleware changes needed.
- New env: nothing manual — Stripe secrets are provisioned by `enable_stripe_payments`.

## 9. Out of scope (v1)

- Real-time shared editing for Family lists (rows are shared via `family_id`, but no presence / live cursors).
- Per-seat permissions beyond owner vs member.
- Coupons, referrals, affiliate program.
- Localized pricing.
- In-app cookie consent banner UI (we ship the policy page + a no-op `Manage cookies` link; full CMP integration is a follow-up).
- Replacing legal placeholder copy with attorney-reviewed text — explicitly the user's responsibility before launch.

## 10. Build order

1. Migration (subscriptions/families/invitations/contact_messages + entitlements fn).
2. `src/lib/plans.ts` + `useEntitlements()`.
3. Marketing layout + homepage + pricing + features + about + contact + changelog.
4. Legal templates (6 files) + footer wiring.
5. Move `_authenticated/index.tsx` → `today.tsx`; update nav.
6. Paywall banner + soft gates in grocery / assistant / calendar / history / exports.
7. `enable_stripe_payments` → products → checkout fn → billing portal fn → webhook.
8. `/billing` page + trial countdown banner.
9. Update `__root.tsx` head defaults (title/description) to plan.It branding.
