ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS summary text,
  ADD COLUMN IF NOT EXISTS summary_json jsonb,
  ADD COLUMN IF NOT EXISTS summary_model text,
  ADD COLUMN IF NOT EXISTS summary_error text,
  ADD COLUMN IF NOT EXISTS summarized_at timestamptz;

CREATE INDEX IF NOT EXISTS documents_needs_summary_idx
  ON public.documents (user_id)
  WHERE summarized_at IS NULL AND deleted_at IS NULL;