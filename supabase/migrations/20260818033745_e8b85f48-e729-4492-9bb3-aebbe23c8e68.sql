CREATE TABLE public.outbound_call_retries (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  call_id uuid,
  to_number text NOT NULL,
  contact_name text,
  purpose text,
  first_message text,
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  requested_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 6,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending',
  last_error text,
  last_diagnosis jsonb,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX outbound_call_retries_due_idx
  ON public.outbound_call_retries (status, next_attempt_at);
CREATE INDEX outbound_call_retries_user_idx
  ON public.outbound_call_retries (user_id, created_at DESC);

GRANT SELECT, UPDATE ON public.outbound_call_retries TO authenticated;
GRANT ALL ON public.outbound_call_retries TO service_role;

ALTER TABLE public.outbound_call_retries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own call retries"
  ON public.outbound_call_retries FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can cancel their own call retries"
  ON public.outbound_call_retries FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER outbound_call_retries_touch
  BEFORE UPDATE ON public.outbound_call_retries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();