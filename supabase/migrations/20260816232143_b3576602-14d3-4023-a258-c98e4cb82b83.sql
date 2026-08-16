CREATE TABLE IF NOT EXISTS public.slack_user_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slack_user_id text,
  slack_email text,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS slack_user_links_user_uidx ON public.slack_user_links (slack_user_id) WHERE slack_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS slack_user_links_email_uidx ON public.slack_user_links (lower(slack_email)) WHERE slack_email IS NOT NULL;

GRANT SELECT ON public.slack_user_links TO authenticated;
GRANT ALL ON public.slack_user_links TO service_role;
ALTER TABLE public.slack_user_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners and admins read slack links" ON public.slack_user_links;
CREATE POLICY "Owners and admins read slack links" ON public.slack_user_links
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

INSERT INTO public.slack_user_links (slack_user_id, slack_email, user_id, note)
SELECT 'U07FAE9QXFF', 'c@3bi.io', p.user_id, 'Cody Forbes — Slack workspace owner'
FROM public.profiles p
WHERE lower(p.email) = 'codyforbes@gmail.com'
ON CONFLICT DO NOTHING;