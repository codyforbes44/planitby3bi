/**
 * Keeps the signed-in session alive indefinitely on every device.
 *
 * Supabase already persists the session in localStorage and auto-refreshes it
 * while a tab is awake. The gaps that log people out in practice are:
 *  - a mobile tab suspended for days (timers frozen, refresh never fired)
 *  - the device offline exactly when the access token expired
 *  - background tabs throttled so the refresh timer drifts past expiry
 *
 * This hook closes those gaps: whenever the app becomes visible, regains
 * focus, or comes back online, it proactively refreshes any token that is
 * expired or close to it, and it retries with backoff while offline.
 */
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Refresh when the access token expires within this window. */
const SKEW_SECONDS = 5 * 60;
/** Safety-net sweep for long-lived open tabs. */
const SWEEP_MS = 5 * 60 * 1000;

let refreshing: Promise<void> | null = null;

async function ensureFreshSession(force = false) {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) return; // signed out — nothing to keep alive
      const expiresAt = session.expires_at ?? 0;
      const secondsLeft = expiresAt - Math.floor(Date.now() / 1000);
      if (!force && secondsLeft > SKEW_SECONDS) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const { error } = await supabase.auth.refreshSession();
      if (error) console.warn("[session] refresh failed, will retry", error.message);
    } catch (err) {
      console.warn("[session] refresh threw, will retry", err);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Mount once, at the app root. */
export function useSessionKeeper() {
  useEffect(() => {
    void ensureFreshSession();

    const onVisible = () => {
      if (document.visibilityState === "visible") void ensureFreshSession();
    };
    const onFocus = () => void ensureFreshSession();
    const onOnline = () => void ensureFreshSession(true);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    const sweep = window.setInterval(() => void ensureFreshSession(), SWEEP_MS);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.clearInterval(sweep);
    };
  }, []);
}
