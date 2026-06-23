ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL;
CREATE INDEX IF NOT EXISTS expenses_archived_at_idx ON public.expenses (user_id, archived_at);