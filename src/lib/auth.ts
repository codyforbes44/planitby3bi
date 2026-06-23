import type { QueryClient } from "@tanstack/react-query";
import type { Router } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/**
 * Canonical sign-out flow.
 *
 * Order matters — cancel in-flight queries so the trailing 401 storm
 * from RLS-protected requests never lands; clear the cache so the
 * back button can't restore protected data; then sign out; then
 * replace history so the protected route stays off the back stack.
 */
export async function signOutAndRedirect(
  router: Router<any, any>,
  queryClient: QueryClient,
) {
  await queryClient.cancelQueries();
  queryClient.clear();
  await supabase.auth.signOut();
  await router.navigate({ to: "/auth", replace: true });
}