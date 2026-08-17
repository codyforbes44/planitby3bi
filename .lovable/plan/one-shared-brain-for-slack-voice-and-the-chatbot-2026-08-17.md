# One shared brain for Slack, voice, and the chatbot

Today Slack only understands the shorthand commands (`add todo`, `upd wf-task`…).
Anything conversational — "what's due this week?", "how much do I owe on the
Woody Ford card?", "summarize the lease I uploaded" — gets the cheat-sheet
instead of an answer. Voice already has the full picture: 79 tools plus a system
prompt that loads your whole platform state. This plan gives Slack that same
brain, and makes all three channels read from one source of truth.

## What changes for you

- DM Jessica in Slack, @mention her, or write in #plan-it and she answers like
  she does on the phone: she can look up tasks, priorities, expenses,
  appointments, grocery, calls, contacts, documents and their summaries, and
  she can create, update, complete and delete items conversationally — not just
  through the shorthand.
- Shorthand commands keep working exactly as they do now, and stay instant
  (no model call for them).
- She remembers the thread: replies in a Slack thread carry that thread's prior
  turns, so "make it Friday instead" works.
- Same knowledge everywhere: one prompt and one tool set power voice, the
  in-app chatbot, and Slack. Adding a capability later lights up all three.

## Privacy stance (default)

Slack messages are not an authenticated app session and channels can have other
members, so Slack gets the non-private view only: no vault note bodies, no
`is_private` items, no private titles. If asked, she says that has to happen in
the app or by voice with the vault unlocked. Documents she can discuss are the
non-private ones, same as voice without an unlock.

## How it will work

1. A shared assistant module runs a tool-calling loop against the same tool
   catalog the ElevenLabs agent uses, starting with a full platform snapshot so
   she always knows current state.
2. Slack event → shorthand command? execute as today. Otherwise, if it's a DM,
   a mention, or a channel she's in, hand the text to the shared assistant and
   post the answer in-thread.
3. Writes she performs conversationally are logged in the same Slack activity
   log, so the Slack tab shows what she did and why.

## Technical notes

- `src/lib/agent-prompt.ts` — move `SYSTEM_PROMPT` out of
  `src/routes/api/public/agent-sync.ts` into a shared module with a channel
  parameter (`voice` | `slack`), so ElevenLabs sync and the Slack brain use the
  identical text. Channel-specific lines (spoken read-backs, session_token
  rules) become conditional; the capability inventory is shared.
- `src/lib/assistant-brain.server.ts` — AI SDK `streamText` + `await
  result.text` on `openai/gpt-5.6-sol` through the existing
  `createLovableAiGatewayProvider`, tools defined with `tool()` + small Zod
  input schemas (no bounds/enums per gateway rules), `stopWhen:
  stepCountIs(50)`, wrapped in `NoObjectGeneratedError`-safe error handling.
  Each tool `execute` forwards to the existing dispatcher.
- Dispatcher reuse: Slack calls `/api/public/agent-tools` server-to-server over
  the existing trusted HMAC path (`AGENT_SYNC_ADMIN_TOKEN`, timestamped
  signature) with the resolved `user_id`. To keep the privacy stance, the brain
  passes a new `channel: "slack"` field; the route treats it as
  vault-locked — `PRIVATE_TOOLS` and `include_private` are refused with the
  existing `vault_locked` code rather than granted as the harness path does
  today. That is the only edit inside `agent-tools.ts`, so the 2.4k-line
  dispatcher isn't refactored.
- Tool exposure for Slack: reuse `DISPATCHER_TOOLS` minus the outbound-call
  confirm/schedule pair and `admin_*` (still reachable by voice/app), so a Slack
  message can't place a phone call or run moderation.
- `src/lib/slack-intake.server.ts` — after `parseCommand` returns null, replace
  the cheat-sheet path with the brain call for DMs/mentions/member channels;
  keep the silent-ignore for plain channel chatter with no mention. Cheat-sheet
  becomes the fallback only when the model call itself fails. Log outcome as
  `status: "done"` with `command: "chat"`.
- Thread memory: new `slack_thread_turns` table (`user_id`, `channel`,
  `thread_ts`, `role`, `content`, `created_at`) with RLS (owner reads own,
  admin reads all, service-role writes) plus GRANTs; the brain loads the last
  ~20 turns for `thread_ts` and appends the new pair. Stateless-worker safe.
- Slack tab in `src/components/gmail-panel.tsx`: show conversational turns
  alongside command rows so the activity feed reflects both.
- `scripts/verify-agent-tools.ts` + `docs/slack-setup.md`: extend the harness to
  assert the Slack brain answers a read-only question end to end, and document
  the privacy stance and the shared-prompt location.
- In-app chatbot: it is ElevenLabs voice today, so it inherits the shared prompt
  automatically via `agent-sync`; no separate text path is added unless you want
  one.
