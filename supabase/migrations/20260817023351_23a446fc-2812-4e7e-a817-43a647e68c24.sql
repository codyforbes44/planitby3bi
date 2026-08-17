DROP FUNCTION IF EXISTS public.admin_list_agent_assignments(integer, text);

CREATE OR REPLACE FUNCTION public.admin_list_agent_assignments(_limit integer DEFAULT 200, _search text DEFAULT NULL::text)
 RETURNS TABLE(user_id uuid, email text, plan text, status text, agent_id text, phone_number_id text, phone_number text, persona_name text, persona_email text, label text, notes text, active boolean, assigned_by_email text, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, s.plan, s.status,
         a.agent_id, a.phone_number_id, a.phone_number, a.persona_name, a.persona_email,
         a.label, a.notes, COALESCE(a.active, false),
         (SELECT au.email::text FROM auth.users au WHERE au.id = a.assigned_by),
         a.updated_at
  FROM auth.users u
  LEFT JOIN public.subscriptions s ON s.user_id = u.id
  LEFT JOIN public.agent_assignments a ON a.user_id = u.id
  WHERE _search IS NULL OR u.email ILIKE '%'||_search||'%'
  ORDER BY (a.user_id IS NOT NULL) DESC, u.created_at DESC
  LIMIT GREATEST(1, LEAST(_limit, 1000));
END $function$;

REVOKE ALL ON FUNCTION public.admin_list_agent_assignments(integer, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_list_agent_assignments(integer, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_agent_assignment(
  _user uuid,
  _agent_id text,
  _phone_number_id text DEFAULT NULL::text,
  _label text DEFAULT NULL::text,
  _notes text DEFAULT NULL::text,
  _active boolean DEFAULT true,
  _phone_number text DEFAULT NULL::text,
  _persona_name text DEFAULT NULL::text,
  _persona_email text DEFAULT NULL::text
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _agent_id IS NULL OR length(trim(_agent_id)) < 6 THEN RAISE EXCEPTION 'agent id required'; END IF;
  INSERT INTO public.agent_assignments (user_id, agent_id, phone_number_id, phone_number, persona_name, persona_email, label, notes, active, assigned_by)
  VALUES (_user, trim(_agent_id),
          nullif(trim(coalesce(_phone_number_id,'')),''),
          nullif(trim(coalesce(_phone_number,'')),''),
          nullif(trim(coalesce(_persona_name,'')),''),
          nullif(trim(coalesce(_persona_email,'')),''),
          nullif(trim(coalesce(_label,'')),''), nullif(trim(coalesce(_notes,'')),''),
          coalesce(_active, true), auth.uid())
  ON CONFLICT (user_id) DO UPDATE SET
    agent_id = EXCLUDED.agent_id,
    phone_number_id = EXCLUDED.phone_number_id,
    phone_number = EXCLUDED.phone_number,
    persona_name = EXCLUDED.persona_name,
    persona_email = EXCLUDED.persona_email,
    label = EXCLUDED.label,
    notes = EXCLUDED.notes,
    active = EXCLUDED.active,
    assigned_by = auth.uid(),
    updated_at = now();
  INSERT INTO public.admin_audit_log (actor, action, target_user, details)
  VALUES (auth.uid(), 'set_agent_assignment', _user,
    jsonb_build_object('agent_id', trim(_agent_id), 'phone_number_id', _phone_number_id, 'active', coalesce(_active, true)));
END $function$;

REVOKE ALL ON FUNCTION public.admin_set_agent_assignment(uuid, text, text, text, text, boolean, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_assignment(uuid, text, text, text, text, boolean, text, text, text) TO authenticated;