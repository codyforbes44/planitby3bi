import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type FamilyMember = {
  user_id: string;
  seat_role: "owner" | "member";
  joined_at: string;
  email: string | null;
};
export type FamilyInvitation = {
  id: string;
  email: string;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
};
export type FamilyOverview = {
  family: { id: string; name: string; seat_limit: number } | null;
  role: "owner" | "member" | null;
  members: FamilyMember[];
  invitations: FamilyInvitation[];
  seatsUsed: number;
};

export const getFamilyOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FamilyOverview> => {
    const { supabase, userId } = context;

    const { data: sub } = await supabase
      .from("subscriptions")
      .select("plan,seat_role,family_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (!sub?.family_id) {
      return { family: null, role: null, members: [], invitations: [], seatsUsed: 0 };
    }

    const { data: fam } = await supabase
      .from("families")
      .select("id,name,seat_limit")
      .eq("id", sub.family_id)
      .maybeSingle();

    const role = (sub.seat_role ?? "member") as "owner" | "member";

    if (role !== "owner") {
      return {
        family: fam ? { id: fam.id, name: fam.name, seat_limit: fam.seat_limit } : null,
        role,
        members: [],
        invitations: [],
        seatsUsed: 0,
      };
    }

    const [{ data: members }, { data: invites }] = await Promise.all([
      supabase.rpc("family_members_for_owner"),
      supabase
        .from("family_invitations")
        .select("id,email,token,expires_at,accepted_at,created_at")
        .eq("family_id", sub.family_id)
        .order("created_at", { ascending: false }),
    ]);

    return {
      family: fam ? { id: fam.id, name: fam.name, seat_limit: fam.seat_limit } : null,
      role,
      members: (members ?? []) as FamilyMember[],
      invitations: (invites ?? []) as FamilyInvitation[],
      seatsUsed: (members ?? []).length,
    };
  });

export const ensureFamily = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("ensure_family_for_owner");
    if (error) throw new Error(error.message);
    return { familyId: data as string };
  });

export const inviteFamilyMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().email().max(200) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    // ensure family exists
    await context.supabase.rpc("ensure_family_for_owner");
    const { data: inv, error } = await context.supabase.rpc("invite_family_member", {
      _email: data.email,
    });
    if (error) throw new Error(error.message);
    return inv as FamilyInvitation;
  });

export const revokeFamilyInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("family_invitations")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeFamilyMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("revoke_family_member", {
      _member: data.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const leaveFamily = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.rpc("leave_family");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const acceptFamilyInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: z.string().min(8) }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: famId, error } = await context.supabase.rpc("accept_family_invitation", {
      _token: data.token,
    });
    if (error) throw new Error(error.message);
    return { familyId: famId as string };
  });

export const lookupInvitation = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ token: z.string().min(8) }).parse(d))
  .handler(async ({ data }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
    );
    const { data: rows, error } = await sb.rpc("get_invitation_by_token", { _token: data.token });
    if (error) throw new Error(error.message);
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row) return null;
    return {
      familyName: row.family_name as string,
      email: row.email as string,
      expiresAt: row.expires_at as string,
      acceptedAt: row.accepted_at as string | null,
    };
  });
