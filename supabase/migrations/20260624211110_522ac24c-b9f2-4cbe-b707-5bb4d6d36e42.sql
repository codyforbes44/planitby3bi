
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  location text,
  notes text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  all_day boolean NOT NULL DEFAULT false,
  recurrence text NOT NULL DEFAULT 'none',
  recur_interval integer NOT NULL DEFAULT 1,
  byweekday text[] NOT NULL DEFAULT '{}',
  done boolean NOT NULL DEFAULT false,
  is_private boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_recurrence_chk
  CHECK (recurrence IN ('none','daily','weekly','monthly','yearly','custom')),
  ADD CONSTRAINT appointments_interval_chk CHECK (recur_interval >= 1);

CREATE INDEX appointments_user_starts_idx
  ON public.appointments (user_id, starts_at)
  WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
GRANT ALL ON public.appointments TO service_role;

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own appointments"
  ON public.appointments
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
