-- Remove every privilege except SELECT for authenticated and anon.
REVOKE ALL ON public.user_roles FROM authenticated;
REVOKE ALL ON public.user_roles FROM anon;
GRANT SELECT ON public.user_roles TO authenticated;

-- Service role keeps full access for server-side role management.
GRANT ALL ON public.user_roles TO service_role;

-- Explicit deny policies so RLS-level intent is enforceable and visible to scanners.
DROP POLICY IF EXISTS "no client inserts" ON public.user_roles;
DROP POLICY IF EXISTS "no client updates" ON public.user_roles;
DROP POLICY IF EXISTS "no client deletes" ON public.user_roles;

CREATE POLICY "no client inserts" ON public.user_roles
  FOR INSERT TO authenticated, anon WITH CHECK (false);
CREATE POLICY "no client updates" ON public.user_roles
  FOR UPDATE TO authenticated, anon USING (false) WITH CHECK (false);
CREATE POLICY "no client deletes" ON public.user_roles
  FOR DELETE TO authenticated, anon USING (false);