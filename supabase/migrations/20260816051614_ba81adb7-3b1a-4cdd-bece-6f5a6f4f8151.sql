REVOKE EXECUTE ON FUNCTION public.admin_list_agent_assignments(integer, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.admin_set_agent_assignment(uuid, text, text, text, text, boolean) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.admin_clear_agent_assignment(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.resolve_agent_for_user(uuid) FROM anon, public, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_agent_assignments(integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_assignment(uuid, text, text, text, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_clear_agent_assignment(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_agent_for_user(uuid) TO service_role;