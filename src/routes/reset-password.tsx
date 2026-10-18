import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { AlertCircle, Loader2 } from "lucide-react";
import { BRAND_NAME } from "@/lib/plans";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () =>
    pageMeta({
      title: "Reset password — plan.It",
      description: "Reset your plan.It password using the recovery link sent to your email to regain account access.",
      path: "/reset-password",
      noindex: true,
    }),
  component: ResetPasswordPage,
});

type Phase =
  | { kind: "validating" }
  | { kind: "ready" }
  | { kind: "error"; title: string; message: string };

function readHashError(): { code?: string; description?: string } | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const err = params.get("error") ?? params.get("error_code");
  if (!err) return null;
  return {
    code: params.get("error_code") ?? params.get("error") ?? undefined,
    description: params.get("error_description") ?? undefined,
  };
}

function describeRecoveryError(e: { code?: string; description?: string }) {
  const code = (e.code ?? "").toLowerCase();
  const desc = (e.description ?? "").replace(/\+/g, " ");
  if (code.includes("expired") || desc.toLowerCase().includes("expired")) {
    return { title: "This reset link has expired", message: "Request a new one from the sign-in page." };
  }
  if (code.includes("otp") || code.includes("invalid") || code.includes("access_denied")) {
    return { title: "This reset link is invalid", message: "Request a new one from the sign-in page." };
  }
  return { title: "We couldn\u2019t verify that link", message: desc || "Request a new reset link to continue." };
}

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>({ kind: "validating" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // 1. Hash-level error from Supabase (expired/invalid token, etc.)
    const hashErr = readHashError();
    if (hashErr) {
      const d = describeRecoveryError(hashErr);
      setPhase({ kind: "error", ...d });
      return;
    }

    // 2. Subscribe before checking session so PASSWORD_RECOVERY is never missed.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === "PASSWORD_RECOVERY" || ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session)) {
        setPhase({ kind: "ready" });
      }
    });

    // 3. Existing session counts as ready.
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) setPhase({ kind: "ready" });
    });

    // 4. Hard timeout — no token, no session, no recovery event.
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      setPhase((current) =>
        current.kind === "validating"
          ? {
              kind: "error",
              title: "No reset session found",
              message: "Open the link from your most recent password-reset email, or request a new one.",
            }
          : current,
      );
    }, 4000);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      sub.subscription.unsubscribe();
    };
  }, []);

  // Auto-redirect to /auth after a short delay when in error state.
  useEffect(() => {
    if (phase.kind !== "error") return;
    const t = window.setTimeout(() => {
      navigate({ to: "/auth", replace: true });
    }, 6000);
    return () => window.clearTimeout(t);
  }, [phase.kind, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords don't match");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("expired") || msg.includes("invalid") || msg.includes("session")) {
          setPhase({
            kind: "error",
            title: "This reset session is no longer valid",
            message: "Request a new reset link to continue.",
          });
          return;
        }
        throw error;
      }
      toast.success("Password updated");
      navigate({ to: "/today", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 paper">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8 shadow-sm">
        <div className="text-center mb-6">
          <div className="font-serif text-3xl">{BRAND_NAME}</div>
          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground mt-1">
            Set a new password
          </div>
        </div>

        {phase.kind === "validating" && (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Validating reset link\u2026
          </div>
        )}

        {phase.kind === "error" && (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg">{phase.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{phase.message}</p>
            </div>
            <Button onClick={() => navigate({ to: "/auth", replace: true })} className="w-full">
              Back to sign-in
            </Button>
            <p className="text-[11px] text-muted-foreground">Redirecting in a few seconds\u2026</p>
          </div>
        )}

        {phase.kind === "ready" && (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label htmlFor="password">New password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoFocus />
            </div>
            <div>
              <Label htmlFor="confirm">Confirm password</Label>
              <Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={6} />
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving\u2026" : "Update password"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}