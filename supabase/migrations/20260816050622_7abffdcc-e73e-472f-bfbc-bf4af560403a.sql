REVOKE ALL ON public.document_actionables FROM anon;
REVOKE ALL ON public.document_summary_versions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_actionables TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_summary_versions TO authenticated;
GRANT ALL ON public.document_actionables TO service_role;
GRANT ALL ON public.document_summary_versions TO service_role;