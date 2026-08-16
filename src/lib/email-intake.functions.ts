import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function ensureAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export type IntakeLogRow = {
  id: string;
  message_id: string;
  sender: string;
  subject: string;
  command: string | null;
  status: string;
  detail: string;
  created_at: string;
};

/** Run the inbox pass on demand ("Process now"). Admin only. */
export const processEmailIntake = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { processInbox } = await import("@/lib/email-intake.server");
    const result = await processInbox(supabaseAdmin);
    return { processed: result.processed, results: result.results };
  });

export const listEmailIntakeLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(50).default(15) }).parse(d ?? {}),
  )
  .handler(async ({ data, context }): Promise<IntakeLogRow[]> => {
    const { data: rows, error } = await context.supabase
      .from("email_intake_log")
      .select("id,message_id,sender,subject,command,status,detail,created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []) as IntakeLogRow[];
  });
