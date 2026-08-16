CREATE TABLE public.slack_intake_log (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'plan-it',
  message_ts text not null,
  slack_user text not null default '',
  sender text not null default '',
  text text not null default '',
  user_id uuid references auth.users(id) on delete set null,
  command text,
  status text not null default 'done',
  detail text not null default '',
  created_at timestamptz not null default now(),
  unique (channel, message_ts)
);

GRANT SELECT ON public.slack_intake_log TO authenticated;
GRANT ALL ON public.slack_intake_log TO service_role;

ALTER TABLE public.slack_intake_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read their own slack intake log"
ON public.slack_intake_log FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE INDEX slack_intake_log_created_idx ON public.slack_intake_log (created_at DESC);

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'slack-intake-5min') THEN
    PERFORM cron.unschedule('slack-intake-5min');
  END IF;
  PERFORM cron.schedule(
    'slack-intake-5min',
    '*/5 * * * *',
    $cron$
    SELECT net.http_post(
      url := 'https://planit-me.lovable.app/api/public/slack-intake',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR6ZnFhYWZzcXFtdm94d3h1ZHh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5OTk4MDYsImV4cCI6MjA5NzU3NTgwNn0.hUWvEkMOWM4MGXWtnQL5u_i1clUWzNnwvr1gRllceB4"}'::jsonb,
      body := '{"source":"cron"}'::jsonb
    );
    $cron$
  );
END $$;