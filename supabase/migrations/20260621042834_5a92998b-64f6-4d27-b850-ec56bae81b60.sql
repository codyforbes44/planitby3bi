
REVOKE EXECUTE ON FUNCTION public.rename_task_area(text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_task_area(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_task_area(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_task_area(text, text) TO authenticated;
