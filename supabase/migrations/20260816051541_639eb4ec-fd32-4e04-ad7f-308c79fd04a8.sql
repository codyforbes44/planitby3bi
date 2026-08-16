CREATE TABLE public.agent_assignments (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id text NOT NULL,
  phone_number_id text,
  label text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_assignments TO authenticated;
GRANT ALL ON public.agent_assignments TO service_role;

ALTER TABLE public.agent_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage agent assignments"
ON public.agent_assignments FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER agent_assignments_touch_updated_at
BEFORE UPDATE ON public.agent_assignments
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.admin_list_agent_assignments(_limit integer DEFAULT 200, _search text DEFAULT NULL)
RETURNS TABLE(user_id uuid, email text, plan text, status text, agent_id text, phone_number_id text, label text, notes text, active boolean, assigned_by_email text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, s.plan, s.status,
         a.agent_id, a.phone_number_id, a.label, a.notes, COALESCE(a.active, false),
         (SELECT au.email::text FROM auth.users au WHERE au.id = a.assigned_by),
         a.updated_at
  FROM auth.users u
  LEFT JOIN public.subscriptions s ON s.user_id = u.id
  LEFT JOIN public.agent_assignments a ON a.user_id = u.id
  WHERE _search IS NULL OR u.email ILIKE '%'||_search||'%'
  ORDER BY (a.user_id IS NOT NULL) DESC, u.created_at DESC
  LIMIT GREATEST(1, LEAST(_limit, 1000));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_agent_assignment(
  _user uuid, _agent_id text, _phone_number_id text DEFAULT NULL,
  _label text DEFAULT NULL, _notes text DEFAULT NULL, _active boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _agent_id IS NULL OR length(trim(_agent_id)) < 6 THEN RAISE EXCEPTION 'agent id required'; END IF;
  INSERT INTO public.agent_assignments (user_id, agent_id, phone_number_id, label, notes, active, assigned_by)
  VALUES (_user, trim(_agent_id), nullif(trim(coalesce(_phone_number_id,'')),''),
          nullif(trim(coalesce(_label,'')),''), nullif(trim(coalesce(_notes,'')),''),
          coalesce(_active, true), auth.uid())
  ON CONFLICT (user_id) DO UPDATE SET
    agent_id = EXCLUDED.agent_id,
    phone_number_id = EXCLUDED.phone_number_id,
    label = EXCLUDED.label,
    notes = EXCLUDED.notes,
    active = EXCLUDED.active,
    assigned_by = auth.uid(),
    updated_at = now();
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'set_agent_assignment', _user,
    jsonb_build_object('agent_id', trim(_agent_id), 'phone_number_id', _phone_number_id, 'active', coalesce(_active, true)));
END $$;

CREATE OR REPLACE FUNCTION public.admin_clear_agent_assignment(_user uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.agent_assignments WHERE user_id = _user;
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'clear_agent_assignment', _user, '{}'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.resolve_agent_for_user(_user uuid)
RETURNS TABLE(agent_id text, phone_number_id text, label text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT a.agent_id, a.phone_number_id, a.label
  FROM public.agent_assignments a
  WHERE a.user_id = _user AND a.active
  LIMIT 1
$$;