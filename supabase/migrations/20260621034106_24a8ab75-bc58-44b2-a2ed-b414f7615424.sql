ALTER TABLE public.priorities ADD COLUMN IF NOT EXISTS recurrence text NOT NULL DEFAULT 'none';
ALTER TABLE public.priorities ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence text NOT NULL DEFAULT 'none';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS project text;

CREATE OR REPLACE FUNCTION public.seed_initial_data()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_seeded WHERE user_id = uid) THEN RETURN; END IF;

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
    (uid,'Email campaign','business'),(uid,'Buyer ZIP Codes','business'),(uid,'GoDaddy','business'),(uid,'V – Auto','business'),(uid,'Tekion','business'),
    (uid,'Change address','todo'),(uid,'Lease agreement','todo'),(uid,'Vehicle registration','todo'),(uid,'License','todo'),
    (uid,'Amazon','todo'),(uid,'Facebook','todo'),(uid,'Loom','todo'),(uid,'11 labs','todo'),(uid,'Wallpaper','todo');

  INSERT INTO public.user_seeded (user_id) VALUES (uid);
END $function$;