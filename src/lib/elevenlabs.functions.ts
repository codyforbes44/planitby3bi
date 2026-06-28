import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const ELEVENLABS_AGENT_ID = "agent_9601kvxr28rrezbsa0d9wxtgbd3v";

/**
 * Mint a short-lived WebRTC conversation token for the configured ElevenLabs agent.
 * The user must be signed in. The API key never leaves the server.
 */
export const getElevenLabsToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error("ElevenLabs is not connected");

    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${ELEVENLABS_AGENT_ID}`,
      { headers: { "xi-api-key": apiKey } },
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`ElevenLabs token failed: ${res.status} ${body}`);
    }
    const { token } = (await res.json()) as { token: string };
    // Look up role + email so the agent knows the caller's access level
    // and can offer admin tooling only when appropriate.
    const [{ data: isAdminRow }, { data: claims }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      Promise.resolve({ data: context.claims }),
    ]);
    const isAdmin = !!isAdminRow;
    const email = (claims as any)?.email ?? "";
    return {
      token,
      userId: context.userId,
      agentId: ELEVENLABS_AGENT_ID,
      isAdmin,
      email,
    };
  });