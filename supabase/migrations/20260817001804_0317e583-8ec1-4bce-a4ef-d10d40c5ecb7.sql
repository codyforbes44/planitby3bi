CREATE TABLE public.slack_thread_turns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  channel text NOT NULL,
  thread_ts text NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  tools text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX slack_thread_turns_thread_idx ON public.slack_thread_turns (channel, thread_ts, created_at);
CREATE INDEX slack_thread_turns_user_idx ON public.slack_thread_turns (user_id, created_at DESC);

GRANT SELECT ON public.slack_thread_turns TO authenticated;
GRANT ALL ON public.slack_thread_turns TO service_role;

ALTER TABLE public.slack_thread_turns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read their own slack turns"
ON public.slack_thread_turns FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Admins read all slack turns"
ON public.slack_thread_turns FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));