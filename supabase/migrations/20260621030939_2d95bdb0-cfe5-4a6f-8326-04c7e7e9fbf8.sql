
-- priorities
CREATE TABLE public.priorities (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  title TEXT NOT NULL,
  note TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  done BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.priorities TO authenticated;
GRANT ALL ON public.priorities TO service_role;
ALTER TABLE public.priorities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own priorities" ON public.priorities FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- expenses
CREATE TABLE public.expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  category TEXT,
  due_date DATE,
  recurrence TEXT NOT NULL DEFAULT 'monthly',
  paid BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own expenses" ON public.expenses FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- pawn_items
CREATE TABLE public.pawn_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  item TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  deadline DATE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pawn_items TO authenticated;
GRANT ALL ON public.pawn_items TO service_role;
ALTER TABLE public.pawn_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pawn" ON public.pawn_items FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- tasks (house/business/todo via area)
CREATE TABLE public.tasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  title TEXT NOT NULL,
  area TEXT NOT NULL CHECK (area IN ('house','business','todo')),
  project TEXT,
  due_date DATE,
  done BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own tasks" ON public.tasks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- chat_messages
CREATE TABLE public.chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  role TEXT NOT NULL,
  content JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own chat" ON public.chat_messages FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- seed tracking
CREATE TABLE public.user_seeded (
  user_id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  seeded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.user_seeded TO authenticated;
GRANT ALL ON public.user_seeded TO service_role;
ALTER TABLE public.user_seeded ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own seed" ON public.user_seeded FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER t_priorities BEFORE UPDATE ON public.priorities FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_expenses BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_pawn BEFORE UPDATE ON public.pawn_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER t_tasks BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- seed function (callable by authenticated user for their own account; idempotent via user_seeded)
CREATE OR REPLACE FUNCTION public.seed_initial_data() RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_seeded WHERE user_id = uid) THEN RETURN; END IF;

  INSERT INTO public.priorities (user_id, title, position) VALUES
    (uid,'Jagar car',0),(uid,'Jagar driving tests',1),(uid,'Car window',2),(uid,'Alignment',3),(uid,'Trustee',4);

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
END $$;

GRANT EXECUTE ON FUNCTION public.seed_initial_data() TO authenticated;
