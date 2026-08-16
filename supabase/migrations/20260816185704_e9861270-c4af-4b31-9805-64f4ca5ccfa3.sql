CREATE TABLE IF NOT EXISTS public.agent_contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT,
  phone TEXT,
  email TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_contacts TO authenticated;
GRANT ALL ON public.agent_contacts TO service_role;

ALTER TABLE public.agent_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own agent contacts" ON public.agent_contacts;
CREATE POLICY "Users manage their own agent contacts"
ON public.agent_contacts FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.set_agent_contacts_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_agent_contacts_updated_at ON public.agent_contacts;
CREATE TRIGGER update_agent_contacts_updated_at
BEFORE UPDATE ON public.agent_contacts
FOR EACH ROW EXECUTE FUNCTION public.set_agent_contacts_updated_at();