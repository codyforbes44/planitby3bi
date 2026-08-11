# ElevenLabs integration review

I read the whole integration: the token-minting server function, the voice bubble UI, the tool webhook dispatcher, the agent sync endpoint, and the tool schemas/prompt. The architecture is solid — single dispatcher, signed requests, 51 tools with real argument schemas, audit logging to `voice_tool_calls`, confirmation flags on destructive tools. Below is what I'd fix, ordered by risk.

## 1. Critical: anyone holding the shared secret can act as any user

`/api/public/agent-tools` authenticates the *caller* (static `x-tool-bearer` = `ELEVENLABS_TOOL_SECRET`, or an HMAC of the body) but then trusts the `user_id` in the body and runs every read/write with the service-role client. The secret alone is therefore enough to read or modify any account's data by swapping `user_id`. There is also no timestamp or nonce, so a signed request can be replayed indefinitely.

Fix: bind the acting user to a short-lived, server-issued grant.
- When the bubble mints a conversation token, also mint a random session token (15–30 min TTL) stored in a new `voice_sessions` row.
- Pass it to the agent as a dynamic variable and require it on every tool call; the dispatcher resolves `user_id` from that row and ignores any `user_id` in the body.
- Add a timestamp header to the HMAC path and reject clock skew over ~5 minutes.

## 2. Private/vault data has no server-side gate

`list_vault_items`, `list_vault_notes`, `list_everything({include_private:true})`, and the vault-note writes are protected only by prompt instructions ("only if the user asks"). A prompt is not an authorization boundary.

Fix: require an explicit unlock — a `vault_unlocked_until` timestamp on the voice session, set through the existing PIN flow, with the dispatcher rejecting private reads/writes when it isn't set. Also keep note bodies out of list responses (titles only) behind a separate gated `read_vault_note(id)`.

## 3. Deletes are inconsistent with the Trash feature

`delete_priority`, `delete_task`, and `remove_grocery_item` hard-delete rows, while the app's Trash relies on `deleted_at`; `delete_expense` writes `archived_at` (recurring-archive semantics) instead of deleting. Voice deletions are therefore unrecoverable or land in the wrong bucket.

Fix: make every voice delete soft (`deleted_at`), matching the UI, and keep archiving separate from deleting.

## 4. List tools can read trashed items aloud

`list_priorities`, `list_tasks`, and `list_grocery` don't filter `deleted_at is null` (pawn and appointments do), so deleted items can reappear in a voice summary.

Fix: add the `deleted_at` filter to every list tool and to `list_calendar`.

## 5. The sync endpoint can silently strip tools

`agent-sync` POST attaches `tool_ids` built only from tools that upserted successfully. Because this runs hourly by cron, one transient ElevenLabs error drops those tools off the agent until the next good run — the agent quietly loses capabilities mid-day.

Fix: resolve ids for the full canonical list (reusing existing ids on failure) and skip the agent PATCH entirely if any tool failed, recording the failure somewhere visible instead of relying on the next run to heal it.

## 6. Environment coupling

The webhook URL and agent id are hardcoded (agent id in three files) and always point at production, so preview/dev voice sessions mutate production data and tool changes can't be tested safely.

Fix: one shared config module exporting the agent id and webhook base from env, with a separate dev agent for preview.

## 7. Hardening and hygiene

- Drop `Access-Control-Allow-Origin: *` and the OPTIONS handler from the tool webhook — it's server-to-server, and CORS only helps an attacker probe it from a browser.
- Add per-user rate limiting and an idempotency key on create tools; the agent retries on timeout, which currently duplicates rows.
- `list_everything` returns full rows from nine tables at session start and after every mutation. Project only the fields the agent needs and cap counts — this is the main latency and token-cost driver against a 20s tool timeout.
- Failures return HTTP 200 with `{ok:false}` (good for the agent, but invisible to HTTP monitoring). The `voice_tool_calls` rows already capture them, so add an admin alert on error-rate spikes.

## 8. Voice UI fixes

- The mute button shows mic icons but calls `setVolume` — it mutes the agent's voice, not your microphone. Relabel it or wire real mic muting.
- The session is never ended on unmount, route change, or tab close, so an open mic can outlive the panel. Add cleanup on unmount and on `pagehide`.
- No text fallback: if mic permission is denied there's no way to use the agent. Text-only mode is a small add and a real accessibility win.
- Show tool activity with friendly names and surface `{ok:false}` hints in the panel, so failures are visible and not only spoken.

## Suggested order

1. Session-bound auth (#1) and the vault gate (#2)
2. Delete/list correctness (#3, #4)
3. Sync robustness and env config (#5, #6)
4. Hardening, payload slimming, UI fixes (#7, #8)

## Technical notes

New `voice_sessions` table (user_id, token_hash, expires_at, revoked_at, vault_unlocked_until) with grants and RLS restricted to `service_role`. The token is minted inside `getElevenLabsToken`, passed via `dynamicVariables.session_token`, and added to every tool's `request_body_schema` in `agent-sync`. The dispatcher gains a `resolveSession()` step ahead of `dispatch()`. `scripts/verify-agent-tools.ts` and the CI workflow need the same flow — mint a test session server-side rather than passing a raw `user_id`.