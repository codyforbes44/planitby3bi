CREATE TABLE public.assistant_looks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tagline TEXT,
  accent TEXT NOT NULL DEFAULT 'primary',
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assistant_looks TO authenticated;
GRANT ALL ON public.assistant_looks TO service_role;

ALTER TABLE public.assistant_looks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own assistant looks"
ON public.assistant_looks FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_assistant_looks_updated_at
BEFORE UPDATE ON public.assistant_looks
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE POLICY "Users read their own look images"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'assistant-looks' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users upload their own look images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'assistant-looks' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users update their own look images"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'assistant-looks' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users delete their own look images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'assistant-looks' AND (storage.foldername(name))[1] = auth.uid()::text);