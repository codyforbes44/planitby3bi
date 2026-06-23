
DROP POLICY IF EXISTS "own subscription" ON public.subscriptions;

REVOKE ALL ON public.subscriptions FROM authenticated;

GRANT SELECT (
  id, user_id, plan, status, trial_ends_at, current_period_end,
  cancel_at_period_end, stripe_customer_id, stripe_subscription_id,
  family_id, seat_role, created_at, updated_at
) ON public.subscriptions TO authenticated;

CREATE POLICY "own subscription select"
  ON public.subscriptions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

GRANT ALL ON public.subscriptions TO service_role;
