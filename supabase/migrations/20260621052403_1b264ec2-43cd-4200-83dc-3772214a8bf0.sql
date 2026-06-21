
-- Roles
CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "users read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admins read all roles" ON public.user_roles
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Audit log
CREATE TABLE public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL,
  target_user uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.admin_audit_log TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read audit" ON public.admin_audit_log
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- contact_messages: mark-resolved flag
ALTER TABLE public.contact_messages ADD COLUMN IF NOT EXISTS resolved_at timestamptz;

-- Allow admins to read/update contact_messages
DROP POLICY IF EXISTS "admins read contact" ON public.contact_messages;
CREATE POLICY "admins read contact" ON public.contact_messages
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "admins update contact" ON public.contact_messages;
CREATE POLICY "admins update contact" ON public.contact_messages
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Admin-side RPCs (security definer, gated on has_role)
CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  result jsonb;
BEGIN
  IF NOT public.has_role(uid, 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT jsonb_build_object(
    'users', (SELECT count(*) FROM auth.users),
    'subscriptions', (SELECT jsonb_object_agg(plan, c) FROM (
      SELECT plan, count(*) AS c FROM public.subscriptions GROUP BY plan
    ) t),
    'statuses', (SELECT jsonb_object_agg(status, c) FROM (
      SELECT status, count(*) AS c FROM public.subscriptions GROUP BY status
    ) t),
    'trialing_endingsoon', (SELECT count(*) FROM public.subscriptions
      WHERE status = 'trialing' AND trial_ends_at < now() + interval '3 days'),
    'families', (SELECT count(*) FROM public.families),
    'open_messages', (SELECT count(*) FROM public.contact_messages WHERE resolved_at IS NULL),
    'pending_invites', (SELECT count(*) FROM public.family_invitations
      WHERE accepted_at IS NULL AND expires_at > now())
  ) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_users(_limit int DEFAULT 200, _search text DEFAULT NULL)
RETURNS TABLE (
  user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz,
  plan text, status text, trial_ends_at timestamptz, seat_role text, family_id uuid,
  is_admin boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, u.created_at, u.last_sign_in_at,
         s.plan, s.status, s.trial_ends_at, s.seat_role, s.family_id,
         EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'admin')
  FROM auth.users u
  LEFT JOIN public.subscriptions s ON s.user_id = u.id
  WHERE _search IS NULL OR u.email ILIKE '%'||_search||'%'
  ORDER BY u.created_at DESC
  LIMIT _limit;
END $$;

CREATE OR REPLACE FUNCTION public.admin_grant_role(_user uuid, _role public.app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (_user, _role)
  ON CONFLICT (user_id, role) DO NOTHING;
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'grant_role', _user, jsonb_build_object('role', _role));
END $$;

CREATE OR REPLACE FUNCTION public.admin_revoke_role(_user uuid, _role public.app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _user = auth.uid() AND _role = 'admin' THEN RAISE EXCEPTION 'cannot revoke own admin'; END IF;
  DELETE FROM public.user_roles WHERE user_id = _user AND role = _role;
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'revoke_role', _user, jsonb_build_object('role', _role));
END $$;

CREATE OR REPLACE FUNCTION public.admin_override_subscription(
  _user uuid, _plan text, _status text, _trial_ends_at timestamptz
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _plan NOT IN ('free','pro','family') THEN RAISE EXCEPTION 'bad plan'; END IF;
  IF _status NOT IN ('trialing','active','past_due','canceled','expired') THEN RAISE EXCEPTION 'bad status'; END IF;
  INSERT INTO public.subscriptions (user_id, plan, status, trial_ends_at)
  VALUES (_user, _plan, _status, _trial_ends_at)
  ON CONFLICT (user_id) DO UPDATE SET
    plan = EXCLUDED.plan, status = EXCLUDED.status, trial_ends_at = EXCLUDED.trial_ends_at, updated_at = now();
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'override_subscription', _user,
    jsonb_build_object('plan', _plan, 'status', _status, 'trial_ends_at', _trial_ends_at));
END $$;

CREATE OR REPLACE FUNCTION public.admin_end_trial(_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.subscriptions SET status = 'expired', trial_ends_at = now(), updated_at = now()
  WHERE user_id = _user AND status = 'trialing';
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'end_trial', _user, '{}'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_families()
RETURNS TABLE (
  family_id uuid, name text, owner_id uuid, owner_email text, seat_limit int, seats_used int, created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT f.id, f.name, f.owner_id,
         (SELECT u.email::text FROM auth.users u WHERE u.id = f.owner_id),
         f.seat_limit,
         public.family_seat_count(f.id),
         f.created_at
  FROM public.families f
  ORDER BY f.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_messages(_only_open boolean DEFAULT true)
RETURNS SETOF public.contact_messages LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.contact_messages
    WHERE NOT _only_open OR resolved_at IS NULL
    ORDER BY created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_resolve_message(_id uuid, _resolved boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.contact_messages SET resolved_at = CASE WHEN _resolved THEN now() ELSE NULL END
    WHERE id = _id;
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'resolve_message', NULL, jsonb_build_object('message_id', _id, 'resolved', _resolved));
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_audit(_limit int DEFAULT 100)
RETURNS TABLE(id uuid, actor uuid, actor_email text, action text, target_user uuid, target_email text, details jsonb, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT l.id, l.actor,
    (SELECT u.email::text FROM auth.users u WHERE u.id = l.actor),
    l.action, l.target_user,
    (SELECT u.email::text FROM auth.users u WHERE u.id = l.target_user),
    l.details, l.created_at
  FROM public.admin_audit_log l
  ORDER BY l.created_at DESC
  LIMIT _limit;
END $$;

-- Auto-grant admin to codyforbes@gmail.com whenever they exist / sign up
CREATE OR REPLACE FUNCTION public.grant_admin_on_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'codyforbes@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS grant_admin_on_signup ON auth.users;
CREATE TRIGGER grant_admin_on_signup
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_admin_on_signup();

-- Seed existing user
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role FROM auth.users WHERE lower(email) = 'codyforbes@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;
