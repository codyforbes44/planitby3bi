ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS slack_email text;
CREATE INDEX IF NOT EXISTS profiles_slack_email_idx ON public.profiles (lower(slack_email));