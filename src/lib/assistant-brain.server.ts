/**
 * Jessica's shared conversational brain.
 *
 * Voice (ElevenLabs) and Slack now run on the same knowledge base: the same
 * system prompt (src/lib/agent-catalog.ts) and the same tool catalog served by
 * the single dispatcher at /api/public/agent-tools. This module is the
 * non-voice runner — it drives a tool-calling loop for a text channel (Slack
 * today) so she can answer questions about every category, not just execute
 * shorthand commands.
 */
import { createHmac } from "crypto";
import { jsonSchema, stepCountIs, streamText, tool } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { publicBaseUrl, toolWebhookUrl } from "@/lib/agent-config";
import {
  ARG_SCHEMAS,
  describeTool,
  type AgentChannel,
} from "@/lib/agent-catalog";
import { allowedTools, composeSystemPrompt } from "@/lib/agent-settings.server";

const MODEL = "openai/gpt-5.6-sol";
/** Model the shared brain answers with (surfaced in the admin Slack banner). */
export const BRAIN_MODEL = MODEL;
const MAX_TURNS = 20;

export type BrainTurn = { role: "user" | "assistant"; content: string };

export type BrainResult = {
  text: string;
  tools: string[];
  model: string;
};

/**
 * Call our own tool dispatcher over the trusted HMAC path. `channel` tells the
 * dispatcher this is not an unlocked voice session, so vault/private tools and
 * other channel-blocked tools are refused server-side too.
 */
async function callTool(
  tool: string,
  args: Record<string, unknown>,
  userId: string,
  channel: AgentChannel,
  conversationId: string | null,
): Promise<unknown> {
  const secret = process.env["AGENT_SYNC_ADMIN_TOKEN"] ?? process.env["ELEVENLABS_TOOL_SECRET"];
  if (!secret) throw new Error("AGENT_SYNC_ADMIN_TOKEN is not configured");
  const body = JSON.stringify({
    tool,
    args,
    user_id: userId,
    channel,
    conversation_id: conversationId,
  });
  const ts = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  const res = await fetch(toolWebhookUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-tool-signature": signature,
      "x-tool-timestamp": ts,
    },
    body,
  });
  const text = await res.text();
  let parsed: any = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    /* keep raw text */
  }
  if (!res.ok) {
    return { ok: false, error: `dispatcher returned ${res.status}`, detail: parsed };
  }
  return parsed;
}

function inputSchemaFor(name: string) {
  const schema = ARG_SCHEMAS[name];
  return jsonSchema<Record<string, unknown>>({
    type: "object",
    properties: (schema?.properties ?? {}) as Record<string, unknown>,
    ...(schema?.required?.length ? { required: schema.required } : {}),
    additionalProperties: true,
  } as any);
}

/**
 * Answer one text message as Jessica, with the platform tools available.
 * Never throws for model/tool problems — callers get a usable reply string.
 */
export async function askAssistant(opts: {
  userId: string;
  message: string;
  history?: BrainTurn[];
  channel?: AgentChannel;
  conversationId?: string | null;
  context?: string;
}): Promise<BrainResult> {
  const channel: AgentChannel = opts.channel ?? "slack";
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("LOVABLE_API_KEY is not configured");
  // OpenAI models with function tools must go through the gateway Responses
  // API; chat completions rejects tools for this model family.
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey: "lovable-gateway",
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
  });

  const used: string[] = [];
  // User-editable configuration: their prompt/personality/knowledge plus the
  // tools they left enabled for this channel.
  const { prompt, config } = await composeSystemPrompt(channel, opts.userId);
  const names = allowedTools(channel, config);
  const tools = Object.fromEntries(
    names.map((name) => [
      name,
      tool({
        description: describeTool(name),
        inputSchema: inputSchemaFor(name),
        execute: async (args: Record<string, unknown>) => {
          used.push(name);
          try {
            return await callTool(name, args ?? {}, opts.userId, channel, opts.conversationId ?? null);
          } catch (e) {
            return { ok: false, error: e instanceof Error ? e.message : String(e) };
          }
        },
      }),
    ]),
  );

  const system = [
    prompt,
    `\nRUNTIME CONTEXT\n- Current time: ${new Date().toISOString()} (UTC). Resolve relative dates against the user's timezone from get_profile / list_everything.\n- App URL: ${publicBaseUrl()}`,
    opts.context ? `- ${opts.context}` : "",
  ].join("\n");

  const history = (opts.history ?? []).slice(-MAX_TURNS);

  const result = streamText({
    model: provider.responses(MODEL),
    system,
    messages: [...history, { role: "user" as const, content: opts.message }],
    tools,
    stopWhen: stepCountIs(50),
    // The gateway Responses endpoint is stateless: history must be inlined.
    providerOptions: { openai: { store: false } },
    onError: ({ error }: { error: unknown }) =>
      console.error("assistant brain stream error", error),
  });

  let text = "";
  try {
    text = (await result.text).trim();
  } catch (e) {
    throw new Error(`assistant failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!text) text = "I looked into that but came up empty — try asking a different way?";
  return { text, tools: Array.from(new Set(used)), model: MODEL };
}
