
-- Grocery items
CREATE TABLE public.grocery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  qty numeric NOT NULL DEFAULT 1,
  unit text,
  category text NOT NULL DEFAULT 'Other',
  note text,
  aisle text,
  est_price numeric,
  checked boolean NOT NULL DEFAULT false,
  checked_at timestamptz,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.grocery_items TO authenticated;
GRANT ALL ON public.grocery_items TO service_role;
ALTER TABLE public.grocery_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own grocery" ON public.grocery_items FOR ALL TO public
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER grocery_items_touch BEFORE UPDATE ON public.grocery_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX grocery_items_user_idx ON public.grocery_items (user_id, checked, position);

-- Task areas (user-defined nav categories)
CREATE TABLE public.task_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  slug text NOT NULL,
  name text NOT NULL,
  icon text NOT NULL DEFAULT 'ListChecks',
  color text,
  position integer NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_areas TO authenticated;
GRANT ALL ON public.task_areas TO service_role;
ALTER TABLE public.task_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own areas" ON public.task_areas FOR ALL TO public
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER task_areas_touch BEFORE UPDATE ON public.task_areas
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Backfill default areas for every existing user that has any data
INSERT INTO public.task_areas (user_id, slug, name, icon, position)
SELECT DISTINCT u, v.slug, v.name, v.icon, v.pos
FROM (
  SELECT user_id AS u FROM public.tasks
  UNION SELECT user_id FROM public.priorities
  UNION SELECT user_id FROM public.expenses
  UNION SELECT user_id FROM public.pawn_items
) users
CROSS JOIN (VALUES
  ('house','House','Hammer',0),
  ('business','Business','Briefcase',1),
  ('todo','To-do','ListChecks',2)
) AS v(slug,name,icon,pos)
ON CONFLICT (user_id, slug) DO NOTHING;

-- Update seed function so new users also get default areas
CREATE OR REPLACE FUNCTION public.seed_initial_data()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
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
    (uid,'Email campaign','business'),(uid,'Buyer ZIP Codes','business'),(uid,'GoDaddy','business'),(uid,'V – Auto','business'),(uid,'Tekion','business'),
    (uid,'Change address','todo'),(uid,'Lease agreement','todo'),(uid,'Vehicle registration','todo'),(uid,'License','todo'),
    (uid,'Amazon','todo'),(uid,'Facebook','todo'),(uid,'Loom','todo'),(uid,'11 labs','todo'),(uid,'Wallpaper','todo');

  INSERT INTO public.user_seeded (user_id) VALUES (uid);
END $function$;

-- Rename helper: change a slug (and cascade to tasks.area) atomically
CREATE OR REPLACE FUNCTION public.rename_task_area(_old_slug text, _new_slug text, _new_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _new_slug IS NULL OR length(_new_slug) = 0 THEN RAISE EXCEPTION 'slug required'; END IF;
  IF _old_slug <> _new_slug AND EXISTS (SELECT 1 FROM public.task_areas WHERE user_id = uid AND slug = _new_slug) THEN
    RAISE EXCEPTION 'slug already exists';
  END IF;
  UPDATE public.task_areas SET slug = _new_slug, name = _new_name
    WHERE user_id = uid AND slug = _old_slug;
  IF _old_slug <> _new_slug THEN
    UPDATE public.tasks SET area = _new_slug WHERE user_id = uid AND area = _old_slug;
  END IF;
END $function$;

-- Delete helper: optionally reassign tasks to a target area or delete them
CREATE OR REPLACE FUNCTION public.delete_task_area(_slug text, _reassign_to text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _reassign_to IS NOT NULL THEN
    UPDATE public.tasks SET area = _reassign_to WHERE user_id = uid AND area = _slug;
  ELSE
    DELETE FROM public.tasks WHERE user_id = uid AND area = _slug;
  END IF;
  DELETE FROM public.task_areas WHERE user_id = uid AND slug = _slug;
END $function$;
