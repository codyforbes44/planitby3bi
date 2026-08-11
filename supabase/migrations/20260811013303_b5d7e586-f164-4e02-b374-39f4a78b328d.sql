ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS reimbursable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reimburse_from text,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS reimbursed_at timestamptz;

CREATE INDEX IF NOT EXISTS expenses_reimbursable_idx
  ON public.expenses (user_id, reimbursable)
  WHERE reimbursable = true;