CREATE OR REPLACE FUNCTION public.seed_initial_data()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  INSERT INTO public.subscriptions (user_id, plan, status, trial_ends_at)
  VALUES (uid, 'free', 'trialing', now() + interval '14 days')
  ON CONFLICT (user_id) DO NOTHING;

  IF EXISTS (SELECT 1 FROM public.user_seeded WHERE user_id = uid) THEN RETURN; END IF;

  INSERT INTO public.task_areas (user_id, slug, name, icon, position) VALUES
    (uid,'house','House','Hammer',0),
    (uid,'business','Business','Briefcase',1),
    (uid,'todo','To-do','ListChecks',2)
  ON CONFLICT (user_id, slug) DO NOTHING;

  INSERT INTO public.priorities (user_id, title, position, due_date) VALUES
    (uid,'Jagar car',0,NULL),
    (uid,'Jagar driving tests',1, (CURRENT_DATE + INTERVAL '7 day')::date),
    (uid,'Car window',2, (CURRENT_DATE + INTERVAL '3 day')::date),
    (uid,'Alignment',3, (CURRENT_DATE + INTERVAL '5 day')::date),
    (uid,'Trustee',4,NULL);

  INSERT INTO public.expenses (user_id, name, amount, category) VALUES
    (uid,'eBay',35,'subscription'),(uid,'Ally',525,'loan'),(uid,'Storage',60,'utility'),
    (uid,'T-Mobile',105,'utility'),(uid,'Health Ins',35,'insurance'),(uid,'Car insurance',175,'insurance');

  INSERT INTO public.pawn_items (user_id, item, amount, deadline) VALUES
    (uid,'Flashlight',12,'2026-06-30'),(uid,'Oculus',60,'2026-06-20'),(uid,'Shoes',36,'2026-06-21');

  INSERT INTO public.tasks (user_id, title, area) VALUES
    (uid,'Linoleum','house'),(uid,'Paint','house'),(uid,'Trash day','house'),
    (uid,'Email campaign','business'),(uid,'Buyer ZIP Codes','business'),(uid,'GoDaddy','business'),
    (uid,'Change address','todo'),(uid,'Lease agreement','todo'),(uid,'Vehicle registration','todo');

  INSERT INTO public.user_seeded (user_id) VALUES (uid);
END $function$;

GRANT SELECT, UPDATE ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;