ALTER TABLE public.slack_intake_log
  ADD COLUMN IF NOT EXISTS event_id text,
  ADD COLUMN IF NOT EXISTS channel_type text NOT NULL DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS slack_intake_log_event_id_key ON public.slack_intake_log (event_id);
CREATE INDEX IF NOT EXISTS slack_intake_log_created_idx ON public.slack_intake_log (created_at DESC);

GRANT SELECT ON public.slack_intake_log TO authenticated;
GRANT ALL ON public.slack_intake_log TO service_role;

DROP POLICY IF EXISTS "Admins read all slack intake rows" ON public.slack_intake_log;
CREATE POLICY "Admins read all slack intake rows" ON public.slack_intake_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));