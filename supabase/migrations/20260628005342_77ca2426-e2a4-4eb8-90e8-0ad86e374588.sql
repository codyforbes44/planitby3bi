-- New dedicated table; not exposed to anon/authenticated.
CREATE TABLE IF NOT EXISTS public.vault_pins (
  user_id uuid PRIMARY KEY,
  pin_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Migrate existing data.
INSERT INTO public.vault_pins (user_id, pin_hash)
  SELECT user_id, vault_pin_hash FROM public.subscriptions
   WHERE vault_pin_hash IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

GRANT ALL ON public.vault_pins TO service_role;
-- Intentionally no grants to anon/authenticated.

ALTER TABLE public.vault_pins ENABLE ROW LEVEL SECURITY;
-- No policies → all client access denied; only service_role (bypasses RLS) can read/write.

-- Remove the column from subscriptions now that the data lives elsewhere.
ALTER TABLE public.subscriptions DROP COLUMN IF EXISTS vault_pin_hash;