
-- families
CREATE TABLE public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'My Family',
  seat_limit int NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.families TO authenticated;
GRANT ALL ON public.families TO service_role;
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own family" ON public.families FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE TRIGGER families_updated BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- subscriptions
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','family')),
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing','active','past_due','canceled','expired')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  stripe_customer_id text,
  stripe_subscription_id text,
  family_id uuid REFERENCES public.families(id) ON DELETE SET NULL,
  seat_role text NOT NULL DEFAULT 'owner' CHECK (seat_role IN ('owner','member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own subscription" ON public.subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE TRIGGER subscriptions_updated BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- family invitations
CREATE TABLE public.family_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL,
  email text NOT NULL,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_invitations TO authenticated;
GRANT ALL ON public.family_invitations TO service_role;
ALTER TABLE public.family_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own family invites" ON public.family_invitations FOR ALL TO authenticated
  USING (invited_by = auth.uid()) WITH CHECK (invited_by = auth.uid());

-- contact_messages: public can insert, only service_role reads
CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  subject text,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT ALL ON public.contact_messages TO service_role;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone can submit contact" ON public.contact_messages
  FOR INSERT TO anon, authenticated WITH CHECK (true);

-- entitlements helper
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
SECURITY DEFINER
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
GRANT EXECUTE ON FUNCTION public.current_entitlements() TO authenticated;

-- extend seed to create a trialing subscription
CREATE OR REPLACE FUNCTION public.seed_initial_data()
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  -- always ensure a subscription row exists with a fresh trial (idempotent on first call)
  INSERT INTO public.subscriptions (user_id, plan, status, trial_ends_at)
  VALUES (uid, 'free', 'trialing', now() + interval '14 days')
  ON CONFLICT (user_id) DO NOTHING;

  IF EXISTS (SELECT 1 FROM public.user_seeded WHERE user_id = uid) THEN RETURN; END IF;

  INSERT INTO public.task_areas (user_id, slug, name, icon, position) VALUES
    (uid,'house','House','Hammer',0),
    (uid,'business','Business','Briefcase',1),
    (uid,'todo','To-do','ListChecks',2)
  ON CONFLICT (user_id, slug) DO NOTHING;

  INSERT INTO public.priorities (user_id, title, position, due_date) VALUES
    (uid,'Jagar car',0,NULL),
    (uid,'Jagar driving tests',1, (CURRENT_DATE + INTERVAL '7 day')::date),
    (uid,'Car window',2, (CURRENT_DATE + INTERVAL '3 day')::date),
    (uid,'Alignment',3, (CURRENT_DATE + INTERVAL '5 day')::date),
    (uid,'Trustee',4,NULL);

  INSERT INTO public.expenses (user_id, name, amount, category) VALUES
    (uid,'eBay',35,'subscription'),(uid,'Ally',525,'loan'),(uid,'Storage',60,'utility'),
    (uid,'T-Mobile',105,'utility'),(uid,'Health Ins',35,'insurance'),(uid,'Car insurance',175,'insurance');

  INSERT INTO public.pawn_items (user_id, item, amount, deadline) VALUES
    (uid,'Flashlight',12,'2026-06-30'),(uid,'Oculus',60,'2026-06-20'),(uid,'Shoes',36,'2026-06-21');

  INSERT INTO public.tasks (user_id, title, area) VALUES
    (uid,'Linoleum','house'),(uid,'Paint','house'),(uid,'Trash day','house'),
    (uid,'Email campaign','business'),(uid,'Buyer ZIP Codes','business'),(uid,'GoDaddy','business'),
    (uid,'Change address','todo'),(uid,'Lease agreement','todo'),(uid,'Vehicle registration','todo');

  INSERT INTO public.user_seeded (user_id) VALUES (uid);
END $$;

-- backfill subscriptions for existing users
INSERT INTO public.subscriptions (user_id, plan, status, trial_ends_at)
SELECT us.user_id, 'free', 'trialing', now() + interval '14 days'
FROM public.user_seeded us
ON CONFLICT (user_id) DO NOTHING;
