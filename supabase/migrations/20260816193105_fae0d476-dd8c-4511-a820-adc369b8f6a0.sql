CREATE TABLE public.email_intake_log (
  id uuid primary key default gen_random_uuid(),
  message_id text not null unique,
  sender text not null default '',
  user_id uuid references auth.users(id) on delete set null,
  subject text not null default '',
  command text,
  status text not null default 'done',
  detail text not null default '',
  created_at timestamptz not null default now()
);

GRANT SELECT ON public.email_intake_log TO authenticated;
GRANT ALL ON public.email_intake_log TO service_role;

ALTER TABLE public.email_intake_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read their own intake log"
ON public.email_intake_log FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE INDEX email_intake_log_created_idx ON public.email_intake_log (created_at DESC);

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'email-intake-15min') THEN
    PERFORM cron.unschedule('email-intake-15min');
  END IF;
  PERFORM cron.schedule(
    'email-intake-15min',
    '*/15 * * * *',
    $cron$
    SELECT net.http_post(
      url := 'https://planit-me.lovable.app/api/public/email-intake',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR6ZnFhYWZzcXFtdm94d3h1ZHh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5OTk4MDYsImV4cCI6MjA5NzU3NTgwNn0.hUWvEkMOWM4MGXWtnQL5u_i1clUWzNnwvr1gRllceB4"}'::jsonb,
      body := '{"source":"cron"}'::jsonb
    );
    $cron$
  );
END $$;