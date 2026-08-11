REVOKE EXECUTE ON FUNCTION public.resolve_voice_session(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.resolve_voice_session(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.resolve_voice_session(TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_voice_session(TEXT) TO service_role;