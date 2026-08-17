ALTER TABLE public.agent_assignments
  ADD COLUMN IF NOT EXISTS phone_number text,
  ADD COLUMN IF NOT EXISTS persona_name text,
  ADD COLUMN IF NOT EXISTS persona_email text;

UPDATE public.agent_assignments a
SET phone_number = COALESCE(a.phone_number, '+18175338844'),
    persona_name = COALESCE(a.persona_name, 'Jessica'),
    persona_email = COALESCE(a.persona_email, 'planit.cron@gmail.com')
WHERE a.user_id = (SELECT id FROM auth.users WHERE email = 'codyforbes@gmail.com' LIMIT 1);

INSERT INTO public.agent_settings (user_id, persona_name, variables)
SELECT u.id, 'Jessica', jsonb_build_object(
  'assistant_phone', '+18175338844',
  'assistant_email', 'planit.cron@gmail.com'
)
FROM auth.users u
WHERE u.email = 'codyforbes@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET persona_name = COALESCE(public.agent_settings.persona_name, 'Jessica');

INSERT INTO public.agent_contacts (user_id, name, role, phone, email, sort_order)
SELECT u.id, v.name, v.role, v.phone, v.email, v.sort_order
FROM auth.users u
CROSS JOIN (VALUES
  ('Jessica', 'plan.It voice assistant', '+18175338844', 'planit.cron@gmail.com', 0),
  ('Cody Forbes', 'Account owner · escalation', '+18175338844', 'codyforbes@gmail.com', 1)
) AS v(name, role, phone, email, sort_order)
WHERE u.email = 'codyforbes@gmail.com'
  AND NOT EXISTS (
    SELECT 1 FROM public.agent_contacts c WHERE c.user_id = u.id AND c.name = v.name
  );