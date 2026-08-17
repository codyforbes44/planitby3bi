import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const PARTNER_CODE = "MAGNOLIA-FAMILY";

export type RedeemResult = {
  ok: boolean;
  message: string;
  plan?: "family";
};

export const redeemPartnerCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ code: z.string().min(3).max(64) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<RedeemResult> => {
    const code = data.code.trim().toUpperCase();
    if (code !== PARTNER_CODE) {
      return { ok: false, message: "That code isn't valid. Check for typos and try again." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("id, plan, status, family_id, seat_role")
      .eq("user_id", userId)
      .maybeSingle();

    if (sub?.plan === "family" && sub.status === "active") {
      return { ok: true, plan: "family", message: "You're already on the Family plan — enjoy!" };
    }

    let familyId = sub?.family_id ?? null;
    if (!familyId) {
      const { data: existing } = await supabaseAdmin
        .from("families")
        .select("id")
        .eq("owner_id", userId)
        .maybeSingle();
      if (existing?.id) {
        familyId = existing.id;
      } else {
        const { data: fam, error: famErr } = await supabaseAdmin
          .from("families")
          .insert({ owner_id: userId, name: "My family", seat_limit: 5 })
          .select("id")
          .single();
        if (famErr) throw new Error(famErr.message);
        familyId = fam.id;
      }
    }

    const patch = {
      user_id: userId,
      plan: "family" as const,
      status: "active" as const,
      family_id: familyId,
      seat_role: "owner" as const,
      cancel_at_period_end: false,
      updated_at: new Date().toISOString(),
    };

    if (sub?.id) {
      const { error } = await supabaseAdmin.from("subscriptions").update(patch).eq("id", sub.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("subscriptions").insert(patch);
      if (error) throw new Error(error.message);
    }

    return {
      ok: true,
      plan: "family",
      message: "Redeemed! Your complimentary Family plan is active.",
    };
  });
