-- Drop the table-level grant that overrides column-level grants.
REVOKE ALL ON public.subscriptions FROM authenticated;
REVOKE ALL ON public.subscriptions FROM anon;

-- Grant only safe columns to authenticated users (read-only via RLS row scope).
GRANT SELECT (id, user_id, plan, status, trial_ends_at, current_period_end,
              cancel_at_period_end, stripe_customer_id, stripe_subscription_id,
              family_id, seat_role, created_at, updated_at)
  ON public.subscriptions TO authenticated;

-- Service role keeps full access for billing/admin server code.
GRANT ALL ON public.subscriptions TO service_role;