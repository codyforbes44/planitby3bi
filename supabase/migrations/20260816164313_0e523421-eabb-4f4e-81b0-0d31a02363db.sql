CREATE TABLE public.document_buckets (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  color text,
  area_slug text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_buckets TO authenticated;
GRANT ALL ON public.document_buckets TO service_role;

ALTER TABLE public.document_buckets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own document buckets"
ON public.document_buckets FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER document_buckets_touch_updated_at
BEFORE UPDATE ON public.document_buckets
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.documents
  ADD COLUMN bucket_id uuid REFERENCES public.document_buckets(id) ON DELETE SET NULL;

CREATE INDEX documents_bucket_id_idx ON public.documents (bucket_id);