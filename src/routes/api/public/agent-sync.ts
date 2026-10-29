import { createFileRoute } from "@tanstack/react-router";
import { agentId, toolWebhookUrl } from "@/lib/agent-config";
import {
  ARG_SCHEMAS,
  DESTRUCTIVE,
  DISPATCHER_TOOLS,
  argsHintFor,
  describeTool,
  type Prop,
} from "@/lib/agent-catalog";

/**
 * One-off admin endpoint to inspect and update the configured ElevenLabs
 * Convai agent. Guarded by AGENT_SYNC_ADMIN_TOKEN (bearer header). Used to
 * verify the agent has tools/prompt covering every platform capability and
 * patch it via the ElevenLabs API as needed.
 *
 *   GET  /api/public/agent-sync  -> current agent config + dispatcher tools
 *   POST /api/public/agent-sync  -> PATCH the agent with the canonical config
 */

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function checkAuth(request: Request): Response | null {
  const token = process.env.AGENT_SYNC_ADMIN_TOKEN;
  if (!token) return json({ error: "AGENT_SYNC_ADMIN_TOKEN not set" }, 500);
  const got = request.headers.get("authorization");
  if (got !== `Bearer ${token}`) return json({ error: "unauthorized" }, 401);
  return null;
}




type ElResult = { ok: boolean; status: number; body: any };
async function elFetch(apiKey: string, path: string, init?: RequestInit): Promise<ElResult> {
  const res = await fetch(`https://api.elevenlabs.io${path}`, {
    ...init,
    headers: {
      "xi-api-key": apiKey,
      "content-type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

type ToolItem = { id: string; tool_config?: { name?: string } };
async function listAllTools(apiKey: string): Promise<ToolItem[]> {
  const out: ToolItem[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const res = await elFetch(apiKey, `/v1/convai/tools${q}`);
    if (!res.ok) break;
    const items: ToolItem[] = res.body?.tools ?? [];
    out.push(...items);
    if (!res.body?.has_more) break;
    cursor = res.body?.next_cursor ?? null;
    if (!cursor) break;
  }
  return out;
}

/**
 * Each platform tool is exposed to the agent as a webhook that posts to our
 * single dispatcher. We use a static bearer (ELEVENLABS_TOOL_SECRET) so
 * ElevenLabs can authenticate without HMAC.
 */
function buildToolDefs(toolBearer: string) {
  const request_headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-tool-bearer": toolBearer,
  };
  const webhookUrl = toolWebhookUrl();
  return DISPATCHER_TOOLS.map((name) => {
    const schema = ARG_SCHEMAS[name];
    const props = ensureDescriptions(schema?.properties ?? {});
    const argsProp: Record<string, unknown> = {
      type: "object",
      description: argsHintFor(name),
      properties: props,
    };
    if (schema?.required?.length) (argsProp as any).required = schema.required;
    return {
      type: "webhook" as const,
      name,
      description: describeTool(name),
      response_timeout_secs: 20,
      // ElevenLabs honors this on workspace tools to require spoken
      // confirmation before the agent invokes the webhook.
      confirmation_required: DESTRUCTIVE.has(name) ? true : undefined,
      api_schema: {
        url: webhookUrl,
        method: "POST" as const,
        request_headers,
        request_body_schema: {
          type: "object",
          required: ["tool", "session_token"],
          properties: {
            tool: { type: "string", constant_value: name },
            session_token: { type: "string", dynamic_variable: "session_token" },
            conversation_id: { type: "string", dynamic_variable: "conversation_id" },
            args: argsProp,
          },
        },
      },
    };
  });
}

/**
 * ElevenLabs rejects properties that lack a `description`. Walk the schema
 * and fill in a generic description (using the key name) when missing,
 * including nested array `items`.
 */
function ensureDescriptions(props: Record<string, Prop>): Record<string, Prop> {
  const out: Record<string, Prop> = {};
  for (const [key, p] of Object.entries(props)) {
    const copy: Prop = { ...p };
    if (!copy.description) {
      const enumHint = copy.enum?.length ? ` (one of: ${copy.enum.join(", ")})` : "";
      copy.description = `${key}${enumHint}`;
    }
    if (copy.items && !copy.items.description) {
      copy.items = { ...copy.items, description: `${key} item` };
    }
    out[key] = copy;
  }
  return out;
}



export const Route = createFileRoute("/api/public/agent-sync")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const fail = checkAuth(request);
        if (fail) return fail;
        const apiKey = process.env.ELEVENLABS_API_KEY;
        if (!apiKey) return json({ error: "ELEVENLABS_API_KEY missing" }, 500);
        const { syncTargetAgentIds } = await import("@/lib/agent-assignments.server");
        const targets = await syncTargetAgentIds();
        const AGENT = agentId();
        const agent = await elFetch(apiKey, `/v1/convai/agents/${AGENT}`);
        const toolIds: string[] = agent.body?.conversation_config?.agent?.prompt?.tool_ids ?? [];
        const existingTools = await listAllTools(apiKey);
        const attached = toolIds
          .map((id) => existingTools.find((t) => t.id === id))
          .filter(Boolean)
          .map((t: any) => t.tool_config?.name);
        const missing = DISPATCHER_TOOLS.filter((n) => !attached.includes(n));
        return json({
          ok: agent.ok,
          agent_id: AGENT,
          target_agent_ids: targets,
          webhook_url: toolWebhookUrl(),
          dispatcher_tools: DISPATCHER_TOOLS,
          attached_tools: attached,
          missing_from_agent: missing,
          workspace_tools_count: existingTools.length,
          workspace_tools_named: existingTools.map((t) => t.tool_config?.name).filter(Boolean),
          prompt_excerpt:
            agent.body?.conversation_config?.agent?.prompt?.prompt?.slice(0, 200) ?? null,
        });
      },
      POST: async ({ request }) => {
        const fail = checkAuth(request);
        if (fail) return fail;
        const apiKey = process.env.ELEVENLABS_API_KEY;
        if (!apiKey) return json({ error: "ELEVENLABS_API_KEY missing" }, 500);
        const toolBearer = process.env.ELEVENLABS_TOOL_SECRET;
        if (!toolBearer) return json({ error: "ELEVENLABS_TOOL_SECRET missing" }, 500);
        const { syncTargets } = await import("@/lib/agent-assignments.server");
        const { profileAgentPatch } = await import("@/lib/agent-profile-sync.server");
        const { loadAgentConfig, renderSystemPrompt, allowedTools } = await import(
          "@/lib/agent-settings.server"
        );
        // Default platform agent + every agent an admin assigned to a user, so
        // per-user agents always run the same tools and prompt. `?user=<uuid>`
        // narrows the sync to a single account, which is what an individual
        // saving their own Agent Studio settings needs — one user's edit must
        // never republish another account's agent.
        const scopedUser = new URL(request.url).searchParams.get("user");
        const allTargets = await syncTargets();
        const targetPairs = scopedUser
          ? allTargets.filter((t) => t.userId === scopedUser)
          : allTargets;
        const targets = targetPairs.map((t) => t.agentId);
        const AGENT = agentId();

        if (scopedUser && targetPairs.length === 0) {
          // No dedicated agent for this account yet: their saved settings still
          // drive Slack, email and the in-app assistant, so this is not an error.
          return json({ ok: true, scoped_user: scopedUser, agents: [], tool_upsert: [], no_agent: true });
        }

        // 1) Upsert each canonical tool in the workspace tool registry.
        const existing = await listAllTools(apiKey);
        const byName = new Map(existing.map((t) => [t.tool_config?.name, t]));
        const defs = buildToolDefs(toolBearer);
        const resolved: { name: string; id: string; action: string }[] = [];
        const errors: { name: string; error: string }[] = [];
        for (const def of defs) {
          // Tool definitions are workspace-wide; a per-user save only needs the
          // existing ids so it can re-point that user's agent.
          if (scopedUser) {
            const found = byName.get(def.name);
            if (found) resolved.push({ name: def.name, id: found.id, action: "kept-existing" });
            else errors.push({ name: def.name, error: "tool not registered yet" });
            continue;
          }
          try {
            const found = byName.get(def.name);
            if (found) {
              const res = await elFetch(apiKey, `/v1/convai/tools/${found.id}`, {
                method: "PATCH",
                body: JSON.stringify({ tool_config: def }),
              });
              if (!res.ok) throw new Error(JSON.stringify(res.body));
              resolved.push({ name: def.name, id: found.id, action: "updated" });
            } else {
              const res = await elFetch(apiKey, `/v1/convai/tools`, {
                method: "POST",
                body: JSON.stringify({ tool_config: def }),
              });
              if (!res.ok) throw new Error(JSON.stringify(res.body));
              resolved.push({ name: def.name, id: res.body.id, action: "created" });
            }
          } catch (e) {
            // Keep the existing id attached so a transient failure never
            // strips a working tool off the agent.
            const found = byName.get(def.name);
            if (found) resolved.push({ name: def.name, id: found.id, action: "kept-existing" });
            errors.push({ name: def.name, error: e instanceof Error ? e.message : String(e) });
          }
        }

        // 2) Attach tool IDs + system prompt to the agent. If any canonical
        // tool could not be resolved to an id, skip the PATCH entirely rather
        // than publishing an agent with missing capabilities.
        const unresolved = DISPATCHER_TOOLS.filter((n) => !resolved.some((r) => r.name === n));
        if (unresolved.length) {
          return json(
            {
              ok: false,
              skipped_agent_patch: true,
              reason: "some tools failed to upsert; agent left untouched",
              unresolved,
              tool_errors: errors,
            },
            500,
          );
        }
        const idByName = new Map(resolved.map((r) => [r.name, r.id]));
        const DEFAULT_FIRST_MESSAGE =
          "Hi — I've loaded your latest priorities, tasks, expenses, appointments, and lists. What would you like to do?";
        const agentResults: Array<{ agent_id: string; status: number; ok: boolean; error?: unknown }> = [];
        for (const target of targetPairs) {
          // Each assigned agent publishes its owner's editable prompt,
          // personality, knowledge base and enabled tool set.
          const config = await loadAgentConfig(target.userId);
          const ownerTools = target.userId ? allowedTools("voice", config) : DISPATCHER_TOOLS;
          const toolIds = ownerTools
            .map((name) => idByName.get(name))
            .filter((id): id is string => Boolean(id));
          const patch = target.profile ? profileAgentPatch(target.profile, config, toolIds) : {
            conversation_config: {
              agent: {
                prompt: {
                  prompt: renderSystemPrompt("voice", config),
                  tool_ids: toolIds,
                },
                first_message: config.settings.first_message ?? DEFAULT_FIRST_MESSAGE,
                language: "en",
              },
            },
          };
          const res = await elFetch(apiKey, `/v1/convai/agents/${target.agentId}`, {
            method: "PATCH",
            body: JSON.stringify(patch),
          });
          agentResults.push({
            agent_id: target.agentId,
            status: res.status,
            ok: res.ok,
            ...(res.ok ? {} : { error: res.body }),
          });
        }
        const allOk = agentResults.every((r) => r.ok);

        return json(
          {
            ok: allOk && errors.length === 0,
            agent_id: AGENT,
            target_agent_ids: targets,
            agents: agentResults,
            tool_upsert: resolved,
            tool_errors: errors,
            agent_patch_status: agentResults.find((r) => r.agent_id === AGENT)?.status ?? 0,
          },
          allOk && errors.length === 0 ? 200 : 500,
        );
      },
    },
  },
});
