
DROP POLICY IF EXISTS "anyone can submit contact" ON public.contact_messages;
CREATE POLICY "anyone can submit contact" ON public.contact_messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    length(trim(name)) BETWEEN 1 AND 120
    AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND length(trim(body)) BETWEEN 1 AND 5000
    AND (subject IS NULL OR length(subject) <= 200)
  );

CREATE OR REPLACE FUNCTION public.current_entitlements()
RETURNS TABLE (
  plan text,
  status text,
  trial_ends_at timestamptz,
  is_premium boolean,
  is_trialing boolean
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RETURN QUERY SELECT 'free'::text, 'expired'::text, NULL::timestamptz, false, false;
    RETURN;
  END IF;
  RETURN QUERY
  SELECT
    s.plan,
    s.status,
    s.trial_ends_at,
    (s.status = 'active' AND s.plan IN ('pro','family'))
      OR (s.status = 'trialing' AND s.trial_ends_at > now()),
    (s.status = 'trialing' AND s.trial_ends_at > now())
  FROM public.subscriptions s
  WHERE s.user_id = uid
  LIMIT 1;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.current_entitlements() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_entitlements() TO authenticated;
