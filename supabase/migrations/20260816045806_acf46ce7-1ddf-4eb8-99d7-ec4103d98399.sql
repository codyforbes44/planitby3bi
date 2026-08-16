-- Versioned document digests
CREATE TABLE public.document_summary_versions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version integer NOT NULL,
  summary text NOT NULL,
  summary_json jsonb,
  summary_model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_summary_versions TO authenticated;
GRANT ALL ON public.document_summary_versions TO service_role;
ALTER TABLE public.document_summary_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own document summary versions" ON public.document_summary_versions
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_doc_summary_versions_doc ON public.document_summary_versions (document_id, version DESC);

ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS summary_version integer NOT NULL DEFAULT 0;

-- Extracted actionables awaiting user confirmation
CREATE TABLE public.document_actionables (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  summary_version integer NOT NULL DEFAULT 1,
  kind text NOT NULL DEFAULT 'action',
  title text NOT NULL,
  detail text,
  due_date date,
  due_time text,
  all_day boolean NOT NULL DEFAULT true,
  lead_days integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  fingerprint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_actionables_kind_check CHECK (kind IN ('due_date','notice_date','required_document','appointment','action')),
  CONSTRAINT document_actionables_status_check CHECK (status IN ('pending','confirmed','dismissed')),
  UNIQUE (document_id, fingerprint)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_actionables TO authenticated;
GRANT ALL ON public.document_actionables TO service_role;
ALTER TABLE public.document_actionables ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own document actionables" ON public.document_actionables
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_doc_actionables_doc ON public.document_actionables (document_id, status);
CREATE TRIGGER document_actionables_touch BEFORE UPDATE ON public.document_actionables
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Backfill existing digests as version 1
INSERT INTO public.document_summary_versions (user_id, document_id, version, summary, summary_json, summary_model, created_at)
SELECT d.user_id, d.id, 1, d.summary, d.summary_json, d.summary_model, COALESCE(d.summarized_at, now())
FROM public.documents d
WHERE d.summary IS NOT NULL AND length(trim(d.summary)) > 0;

UPDATE public.documents d SET summary_version = 1
WHERE d.summary IS NOT NULL AND length(trim(d.summary)) > 0;