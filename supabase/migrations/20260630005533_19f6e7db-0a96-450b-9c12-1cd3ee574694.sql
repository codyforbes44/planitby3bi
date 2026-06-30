ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS payment_account_name TEXT,
  ADD COLUMN IF NOT EXISTS payment_account_last4 TEXT;

ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_payment_account_last4_check
  CHECK (payment_account_last4 IS NULL OR payment_account_last4 ~ '^[0-9]{4}$');