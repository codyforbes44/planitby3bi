
CREATE TABLE public.voice_tool_calls (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  tool TEXT NOT NULL,
  conversation_id TEXT,
  ok BOOLEAN NOT NULL,
  error_code TEXT,
  error_message TEXT,
  latency_ms INTEGER,
  args JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX voice_tool_calls_created_idx ON public.voice_tool_calls (created_at DESC);
CREATE INDEX voice_tool_calls_user_idx ON public.voice_tool_calls (user_id, created_at DESC);
CREATE INDEX voice_tool_calls_tool_idx ON public.voice_tool_calls (tool, created_at DESC);

GRANT SELECT ON public.voice_tool_calls TO authenticated;
GRANT ALL ON public.voice_tool_calls TO service_role;

ALTER TABLE public.voice_tool_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read voice_tool_calls"
  ON public.voice_tool_calls FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.admin_list_voice_calls(
  _limit INT DEFAULT 200,
  _tool TEXT DEFAULT NULL,
  _only_errors BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
  id UUID,
  created_at TIMESTAMPTZ,
  user_id UUID,
  actor_email TEXT,
  tool TEXT,
  conversation_id TEXT,
  ok BOOLEAN,
  error_code TEXT,
  error_message TEXT,
  latency_ms INTEGER,
  args JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
    SELECT v.id, v.created_at, v.user_id, u.email::text AS actor_email,
           v.tool, v.conversation_id, v.ok, v.error_code, v.error_message,
           v.latency_ms, v.args
    FROM public.voice_tool_calls v
    LEFT JOIN auth.users u ON u.id = v.user_id
    WHERE (_tool IS NULL OR v.tool = _tool)
      AND (NOT _only_errors OR v.ok = FALSE)
    ORDER BY v.created_at DESC
    LIMIT GREATEST(1, LEAST(_limit, 1000));
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_voice_calls(INT, TEXT, BOOLEAN) TO authenticated;
