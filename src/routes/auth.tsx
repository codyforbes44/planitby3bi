import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { z } from "zod";
import { BRAND_NAME } from "@/lib/plans";
import { pageMeta } from "@/lib/seo";

const SAFE_DEFAULT = "/today";

/** Only allow same-origin app paths. Reject protocol-relative, external, and the auth route itself. */
function safeRedirect(value: unknown): string {
  if (typeof value !== "string") return SAFE_DEFAULT;
  const v = value.trim();
  if (!v.startsWith("/")) return SAFE_DEFAULT;
  if (v.startsWith("//") || v.startsWith("/\\")) return SAFE_DEFAULT; // protocol-relative
  if (/[\r\n\t]/.test(v)) return SAFE_DEFAULT;
  if (v === "/auth" || v.startsWith("/auth/") || v.startsWith("/auth?")) return SAFE_DEFAULT;
  return v;
}

const searchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () =>
    pageMeta({
      title: "Sign in — plan.It",
      description: "Sign in or create your plan.It account to start a 14-day Pro trial, with no credit card required.",
      path: "/auth",
      noindex: true,
    }),
  validateSearch: (search) => searchSchema.parse(search),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const target = safeRedirect(redirect) as "/today";
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) navigate({ to: target, replace: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session) {
        navigate({ to: target, replace: true });
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate, target]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Account created");
        navigate({ to: target, replace: true });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: target, replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) toast.error("Google sign-in failed");
    else if (!result.redirected) navigate({ to: target, replace: true });
  };

  const forgotPassword = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error("Enter your email first");
      return;
    }
    setResetting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Reset link sent", { description: "Check your inbox." });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send reset email");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 paper">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8 shadow-sm">
        <div className="text-center mb-6">
          <div className="font-serif text-3xl">{BRAND_NAME}</div>
          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground mt-1">
            Start your 14-day Pro trial
          </div>
          <p className="mt-2 text-xs text-muted-foreground">No credit card required.</p>
        </div>

        <Button onClick={google} variant="outline" className="w-full mb-4">
          Continue with Google
        </Button>

        <div className="flex items-center gap-2 my-4">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">or</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            {mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className="mt-4 w-full text-center text-xs text-muted-foreground hover:text-foreground"
        >
          {mode === "signin" ? "Need an account? Sign up" : "Already have one? Sign in"}
        </button>

        {mode === "signin" && (
          <button
            type="button"
            onClick={forgotPassword}
            disabled={resetting}
            className="mt-2 w-full text-center text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            {resetting ? "Sending\u2026" : "Forgot password?"}
          </button>
        )}
      </div>
    </div>
  );
}