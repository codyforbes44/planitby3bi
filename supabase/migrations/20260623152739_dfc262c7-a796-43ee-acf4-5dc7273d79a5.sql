
CREATE TABLE public.calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_name text not null,
  phone text,
  purpose text,
  scheduled_at timestamptz,
  status text not null default 'pending' check (status in ('pending','completed','missed','voicemail','no_answer','follow_up','cancelled')),
  disposition text,
  follow_up_at timestamptz,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.calls TO authenticated;
GRANT ALL ON public.calls TO service_role;

ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own calls"
ON public.calls FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER calls_touch_updated_at
BEFORE UPDATE ON public.calls
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX calls_user_scheduled_idx ON public.calls (user_id, scheduled_at);
CREATE INDEX calls_user_status_idx ON public.calls (user_id, status);
