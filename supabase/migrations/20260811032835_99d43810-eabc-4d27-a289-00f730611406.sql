CREATE TABLE public.voice_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  revoked_at TIMESTAMP WITH TIME ZONE,
  vault_unlocked_until TIMESTAMP WITH TIME ZONE,
  conversation_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT ALL ON public.voice_sessions TO service_role;

ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;

-- No anon/authenticated grants or policies: these rows are server-only.

CREATE INDEX idx_voice_sessions_user ON public.voice_sessions (user_id, created_at DESC);

CREATE TRIGGER voice_sessions_touch_updated_at
BEFORE UPDATE ON public.voice_sessions
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.resolve_voice_session(_token_hash TEXT)
RETURNS TABLE(session_id UUID, user_id UUID, vault_unlocked BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.id,
         v.user_id,
         (v.vault_unlocked_until IS NOT NULL AND v.vault_unlocked_until > now())
  FROM public.voice_sessions v
  WHERE v.token_hash = _token_hash
    AND v.revoked_at IS NULL
    AND v.expires_at > now()
  LIMIT 1
$$;