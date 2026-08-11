ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_area_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_area_check CHECK (length(trim(area)) BETWEEN 1 AND 64);