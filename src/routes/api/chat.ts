import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import type { Database } from "@/integrations/supabase/types";

const SYSTEM = `You are Atelier, a calm, attentive personal-organization assistant.
The user keeps lists across these sections:
- Priorities: top-of-mind focus items
- Expenses: monthly bills with amounts
- Pawn: items with a redemption deadline (date) and amount
- House / Business / To-do: tasks

Help the user: summarize what's urgent, plan their day, triage pawn deadlines,
suggest what to drop, and when they brain-dump, suggest exactly which section
each item belongs in. Be warm, concise, and concrete. Use short markdown lists.
Today's date is ${new Date().toISOString().slice(0, 10)}.`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ")) {
          return new Response("Unauthorized", { status: 401 });
        }
        const token = auth.slice("Bearer ".length);

        const supabase = createClient<Database>(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          { global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
        );
        const { data: claims } = await supabase.auth.getClaims(token);
        if (!claims?.claims?.sub) return new Response("Unauthorized", { status: 401 });

        const { messages } = (await request.json()) as { messages: UIMessage[] };
        if (!Array.isArray(messages)) return new Response("messages required", { status: 400 });

        // Pull lightweight context to ground the assistant.
        const [pri, exp, paw, tsk] = await Promise.all([
          supabase.from("priorities").select("title,done").eq("done", false),
          supabase.from("expenses").select("name,amount,paid"),
          supabase.from("pawn_items").select("item,amount,deadline,status").eq("status", "active"),
          supabase.from("tasks").select("title,area,done,due_date").eq("done", false),
        ]);
        const ctx = JSON.stringify({
          priorities: pri.data ?? [],
          expenses: exp.data ?? [],
          pawn: paw.data ?? [],
          tasks: tsk.data ?? [],
        });

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const gateway = createLovableAiGatewayProvider(key);
        const result = streamText({
          model: gateway("google/gemini-3-flash-preview"),
          system: `${SYSTEM}\n\nCURRENT USER DATA (JSON):\n${ctx}`,
          messages: await convertToModelMessages(messages),
        });
        return result.toUIMessageStreamResponse({ originalMessages: messages });
      },
    },
  },
});