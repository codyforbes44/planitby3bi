import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type Entitlements = {
  plan: "free" | "pro" | "family";
  status: "trialing" | "active" | "past_due" | "canceled" | "expired";
  trialEndsAt: string | null;
  isPremium: boolean;
  isTrialing: boolean;
  trialDaysLeft: number;
  seatRole: "owner" | "member" | null;
  familyId: string | null;
  gates: {
    grocery: boolean;
    ai: boolean;
    reminders: boolean;
    calendarHistory: boolean;
    exports: boolean;
    unlimitedTasks: boolean;
    unlimitedCategories: boolean;
  };
};

export const getEntitlements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Entitlements> => {
    // Resolve entitlements via RPC so family-seat members inherit from the owner.
    const [{ data: entRows, error: entErr }, { data: subRow }] = await Promise.all([
      context.supabase.rpc("current_entitlements"),
      context.supabase
        .from("subscriptions")
        .select("seat_role,family_id")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    if (entErr) throw new Error(entErr.message);
    const ent = Array.isArray(entRows) ? entRows[0] : entRows;

    const plan = (ent?.plan ?? "free") as Entitlements["plan"];
    const status = (ent?.status ?? "expired") as Entitlements["status"];
    const trialEndsAt = ent?.trial_ends_at ?? null;
    const trialEnd = trialEndsAt ? new Date(trialEndsAt) : null;
    const now = new Date();
    const isTrialing = !!ent?.is_trialing;
    const isPremium = !!ent?.is_premium;
    const trialDaysLeft = trialEnd
      ? Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86_400_000))
      : 0;
    const gate = isPremium;
    return {
      plan, status, trialEndsAt, isPremium, isTrialing, trialDaysLeft,
      seatRole: (subRow?.seat_role ?? null) as "owner" | "member" | null,
      familyId: subRow?.family_id ?? null,
      gates: {
        grocery: gate, ai: gate, reminders: gate, calendarHistory: gate,
        exports: gate, unlimitedTasks: gate, unlimitedCategories: gate,
      },
    };
  });

// Placeholder: once `enable_stripe_payments` is run, swap this for a
// real Stripe Checkout Session URL. For now it returns a marker so the
// UI can show a friendly "payments coming soon" toast.
export const requestUpgrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    plan: z.enum(["pro", "family"]),
    cycle: z.enum(["monthly", "yearly"]),
  }).parse(d))
  .handler(async () => {
    return {
      url: null as string | null,
      reason: "stripe_not_enabled" as const,
    };
  });

export const submitContactMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    name: z.string().min(1).max(120),
    email: z.string().email().max(200),
    subject: z.string().max(200).optional(),
    body: z.string().min(1).max(5000),
  }).parse(d))
  .handler(async ({ data }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
    );
    const { error } = await supabase.from("contact_messages").insert({
      name: data.name.trim(),
      email: data.email.trim(),
      subject: data.subject?.trim() || null,
      body: data.body.trim(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });