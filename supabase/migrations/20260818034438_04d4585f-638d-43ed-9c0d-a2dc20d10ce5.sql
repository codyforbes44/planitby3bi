ALTER TABLE public.calls
  ADD COLUMN IF NOT EXISTS voicemail_left boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS voicemail_transcript text,
  ADD COLUMN IF NOT EXISTS transcript text,
  ADD COLUMN IF NOT EXISTS call_outcome text,
  ADD COLUMN IF NOT EXISTS resolved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS callback_at timestamptz,
  ADD COLUMN IF NOT EXISTS callback_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_callback_attempts integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS outcome_checked_at timestamptz;

CREATE INDEX IF NOT EXISTS calls_outcome_poll_idx
  ON public.calls (outcome_checked_at)
  WHERE conversation_id IS NOT NULL OR batch_id IS NOT NULL;