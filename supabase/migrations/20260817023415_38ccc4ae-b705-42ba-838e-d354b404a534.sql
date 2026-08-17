REVOKE ALL ON FUNCTION public.admin_list_agent_assignments(integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_agent_assignment(uuid, text, text, text, text, boolean, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_agent_assignments(integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_assignment(uuid, text, text, text, text, boolean, text, text, text) TO authenticated, service_role;