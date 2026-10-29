import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { DISPATCHER_TOOLS } from "../src/lib/agent-catalog";
import { EMPTY_AGENT_SETTINGS } from "../src/lib/agent-settings";

const profile = {
  id: "profile-nova", user_id: "owner-nova", name: "Nova", role: "Organizer",
  phone: null, email: null, agent_id: "agent-nova", voice_id: "voice-nova",
  first_message: "Nova is ready.", prompt_extra: "Keep my workflow calm.",
  prompt_override: "You are Nova's personalized assistant.",
};
let profileError = false;
let profiles = [{ ...profile }];
let settings = { ...EMPTY_AGENT_SETTINGS, prompt_override: "Generic owner assistant.", first_message: "Generic greeting.", disabled_tools: [DISPATCHER_TOOLS[0]] };
const patches: Array<{ id: string; body: any }> = [];
const originalFetch = globalThis.fetch;
const originalEnv = {
  token: process.env.AGENT_SYNC_ADMIN_TOKEN,
  key: process.env.ELEVENLABS_API_KEY,
  tool: process.env.ELEVENLABS_TOOL_SECRET,
  agent: process.env.ELEVENLABS_AGENT_ID,
};

mock.module("../src/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from(table: string) {
      const result = table === "agent_contacts" ? { data: profiles, error: profileError ? { message: "unavailable" } : null }
        : table === "agent_assignments" ? { data: [{ agent_id: "agent-nova", user_id: "owner-nova" }, { agent_id: "agent-other", user_id: "owner-other" }], error: null }
        : table === "agent_settings" ? { data: settings, error: null }
        : { data: [{ id: "kb", title: "Current schedule", content: "Updated shared knowledge.", enabled: true, sort_order: 0 }], error: null };
      const query: any = {
        select: () => query, eq: () => query, order: () => query,
        maybeSingle: async () => result,
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
      };
      return query;
    },
  },
}));
mock.module("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));

const { Route } = await import("../src/routes/api/public/agent-sync");
const { syncProfileAgent, profileAgentPatch } = await import("../src/lib/agent-profile-sync.server");
const post = (Route as unknown as { options: { server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } } } }).options.server.handlers.POST;

beforeEach(() => {
  profileError = false;
  profiles = [{ ...profile }];
  patches.length = 0;
  settings = { ...EMPTY_AGENT_SETTINGS, prompt_override: "Generic owner assistant.", first_message: "Generic greeting.", disabled_tools: [DISPATCHER_TOOLS[0]] };
  process.env.AGENT_SYNC_ADMIN_TOKEN = "test-only-sync-token";
  process.env.ELEVENLABS_API_KEY = "test-only-api-key";
  process.env.ELEVENLABS_TOOL_SECRET = "test-only-tool-secret";
  process.env.ELEVENLABS_AGENT_ID = "agent-platform";
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/tools")) return Response.json({ tools: DISPATCHER_TOOLS.map((name, i) => ({ id: `tool-${i}`, tool_config: { name } })), has_more: false });
    if (url.includes("/agents/") && init?.method === "PATCH") patches.push({ id: url.split("/").at(-1) ?? "", body: JSON.parse(String(init.body)) });
    return Response.json({ ok: true });
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries({ AGENT_SYNC_ADMIN_TOKEN: originalEnv.token, ELEVENLABS_API_KEY: originalEnv.key, ELEVENLABS_TOOL_SECRET: originalEnv.tool, ELEVENLABS_AGENT_ID: originalEnv.agent })) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});
function request(scoped = false, authorized = true) {
  return post({ request: new Request(`http://localhost:8080/api/public/agent-sync${scoped ? "?user=owner-nova" : ""}`, { method: "POST", headers: authorized ? { Authorization: "Bearer test-only-sync-token" } : {} }) });
}
function nova() {
  const patch = patches.find((p) => p.id === "agent-nova");
  if (!patch) throw new Error("Nova was not synchronized");
  return patch.body.conversation_config;
}

describe("Agent profile personalization survives every sync entry point", () => {
  test("profile save followed by full/nightly sync keeps the custom base prompt", async () => {
    expect((await syncProfileAgent("owner-nova", profile)).synced).toBe(true);
    const savedPrompt = nova().agent.prompt.prompt;
    patches.length = 0;
    expect((await request()).status).toBe(200);
    expect(nova().agent.prompt.prompt).toBe(savedPrompt);
    expect(savedPrompt).toContain("You are Nova's personalized assistant.");
    expect(savedPrompt).not.toContain("Generic owner assistant.");
    expect(patches.filter((p) => p.id === "agent-nova")).toHaveLength(1);
  });
  test("Agent Studio scoped saves keep profile instructions and identity", async () => {
    settings.prompt_override = "Changed owner's default.";
    expect((await request(true)).status).toBe(200);
    expect(nova().agent.prompt.prompt).toContain("Keep my workflow calm.");
    expect(nova().agent.prompt.prompt).toContain("Your name is Nova.");
    expect(patches.map((p) => p.id)).toEqual(["agent-nova"]);
  });
  test("sync keeps the profile opening line", async () => {
    await request();
    expect(nova().agent.first_message).toBe("Nova is ready.");
  });
  test("sync keeps the selected profile voice", async () => {
    await request();
    expect(nova().tts.voice_id).toBe("voice-nova");
  });
  test("profile overrides still receive updated shared knowledge", async () => {
    await request();
    expect(nova().agent.prompt.prompt).toContain("Updated shared knowledge.");
  });
  test("workspace sync honors the owner's disabled tools", async () => {
    await request();
    expect(nova().agent.prompt.tool_ids).not.toContain("tool-0");
    expect(nova().agent.prompt.tool_ids).toHaveLength(DISPATCHER_TOOLS.length - 1);
  });
  test("profiles without overrides inherit defaults without losing identity", () => {
    const patch = profileAgentPatch({ ...profile, prompt_override: null, first_message: null, voice_id: null }, { settings, knowledge: [] });
    expect(patch.conversation_config.agent.prompt.prompt).toContain("Generic owner assistant.");
    expect(patch.conversation_config.agent.prompt.prompt).toContain("Your name is Nova.");
    expect(patch.conversation_config.agent.first_message).toBe("Generic greeting.");
    expect(patch.conversation_config).not.toHaveProperty("tts");
  });
  test("profile lookup failure aborts rather than publishing generic defaults", async () => {
    profileError = true;
    await expect(request()).rejects.toThrow("sync aborted to preserve personalization");
    expect(patches).toHaveLength(0);
  });
  test("duplicate profile agents abort instead of choosing arbitrary personalization", async () => {
    profiles.push({ ...profile, id: "conflicting-profile" });
    await expect(request()).rejects.toThrow("Multiple profiles share an agent id");
    expect(patches).toHaveLength(0);
  });
  test("workspace endpoint still requires its admin credential", async () => {
    expect((await request(false, false)).status).toBe(401);
    expect(patches).toHaveLength(0);
  });
});