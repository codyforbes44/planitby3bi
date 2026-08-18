# Import Nova's live prompt as its own default

Nova (`agent_9901m09hpa5qf4tvsdcq4ktf7tw7`) currently runs a 9,687-character prompt in ElevenLabs. Today the app can only push prompts out — there is no way to pull an edit made in ElevenLabs back in, and a profile can only *append* extra instructions to the shared default. This adds a one-click import that captures Nova's live prompt and makes it Nova's own full prompt, leaving Jessica and all other profiles on the shared default.

## What you get

- On the Agent profiles screen, each profile with an ElevenLabs agent ID gets an **Import live prompt from ElevenLabs** button.
- Importing shows the fetched prompt (with character count) for review before saving.
- Once saved, that profile uses the imported prompt verbatim as its base instead of your shared default; identity lines (name, role, callback number, mailbox) are still appended so the agent introduces itself correctly.
- A **Revert to shared default** action clears the imported prompt so the profile follows your account default again.
- Nova's future re-syncs and the nightly parity/self-heal job republish the imported prompt, so healing no longer overwrites it with the shared default.

## Technical details

1. Migration: add `prompt_override text` to `public.agent_contacts` (nullable). Existing GRANTs and the owner-scoped RLS policy already cover it.
2. `src/lib/agent-profile-sync.server.ts`
   - `profilePromptFor` uses `row.prompt_override?.trim()` as the base when set, otherwise `renderSystemPrompt("voice", config)`; identity block and `prompt_extra` continue to append.
   - New `fetchAgentPrompt(agentId)` helper reading `conversation_config.agent.prompt.prompt` via the existing `el()` wrapper.
   - Extend `ProfileRow` and the `select` in `syncAllProfileAgents` with `prompt_override`.
3. `src/lib/agent-contacts.functions.ts`
   - New `importProfilePrompt` server fn (auth middleware, validates profile id, ownership-scoped) that fetches the live prompt and returns it without saving.
   - Accept `prompt_override` in the profile create/update validators and persist it, then trigger the existing per-profile sync.
4. `src/routes/_authenticated/agent-profiles.tsx`
   - Add the import button, a review textarea prefilled with the fetched prompt, save, and revert-to-default control; toasts for success/failure.
5. `src/lib/agent-parity.server.ts` / agent-sync: no logic change needed once `profilePromptFor` honours the override, but confirm the nightly heal path routes profile agents through `syncProfileAgent` (it already does via `syncAllProfileAgents`).
6. After shipping, run the import for Nova so its stored default matches the live prompt exactly.
