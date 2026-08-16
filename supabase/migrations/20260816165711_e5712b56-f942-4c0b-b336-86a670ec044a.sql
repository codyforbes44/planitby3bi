ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS area_slug TEXT;
CREATE INDEX IF NOT EXISTS idx_documents_area_slug ON public.documents(user_id, area_slug);
CREATE INDEX IF NOT EXISTS idx_documents_bucket ON public.documents(user_id, bucket_id);