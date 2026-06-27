
# Voice Agent — Best-in-Class Gap Analysis

The agent today has solid coverage: 51 CRUD tools across every entity, HMAC + bearer auth, dynamic `user_id`/`access_level` injection, an hourly self-healing sync cron, and an E2E test harness. To reach best-in-class for a personal-productivity voice assistant, the gaps fall into seven buckets. Each item lists **why it matters**, **what to build**, and **where**.

## 1. Conversation memory & continuity

Today every session starts cold and the agent re-runs `list_everything`. Best-in-class voice agents remember prior context across calls.

- **Persistent conversation transcripts.** Store ElevenLabs `conversation_id` + transcript per user (new `voice_conversations` table). Surface "Resume last conversation" in the AI bubble and inject a short rolling summary as a dynamic variable on the next session.
- **Long-term memory tool.** Add `remember_fact` / `recall_facts` tools backed by a `user_memories` table (key, value, source, created_at). Lets the user say "remember I prefer mornings for workouts" and have it influence future suggestions.
- **Per-session summary on disconnect.** Use ElevenLabs post-call webhook (`conversation_ended`) to write a 1-paragraph recap into `voice_conversations.summary` so the next session opens with continuity.

## 2. Proactive intelligence (not just reactive CRUD)

The agent only answers; it never volunteers. A best-in-class assistant briefs and nudges.

- **Daily briefing tool** `get_daily_brief(tz)` that returns: today's appointments, overdue items, rollover preview, expenses due in 7 days, top 3 priorities. Wire to a "Brief me" quick action in the bubble.
- **Conflict detection** `check_conflicts(starts_at, ends_at)` before `create_appointment` so the agent warns "you already have a dentist at 3pm".
- **Smart suggestions** `suggest_next_actions()` — server-side ranking (overdue → due today → stale priorities → unpaid recurring).
- **Push reminders out-of-band.** Reuse `use-reminders` hook + browser notifications to let the agent schedule a spoken reminder ("remind me to call mom at 6pm") via a new `schedule_reminder` tool backed by `pg_cron` + a push channel.

## 3. Voice-native UX polish

ElevenLabs SDK exposes capabilities the bubble isn't using yet.

- **Interruption / barge-in handling.** Enable `vad_score` + `sendUserActivity()` in `ai-bubble.tsx` so the user can talk over the agent without it stopping mid-word incorrectly.
- **Live transcript display.** Render `user_transcript` and `agent_response` events inline in the bubble so the user can see what was heard and read what was said (also helps accessibility).
- **Audio visualization.** Use `getOutputByteFrequencyData()` to drive a waveform on the mic FAB — strong perceived-quality signal.
- **Text-fallback mode.** Add `textOnly: true` toggle in the bubble for noisy environments / accessibility.
- **Multi-language.** Pull `profile.language` (new field) and pass via `overrides.agent.language` so the agent speaks the user's preferred language; enable language detection in agent config.
- **Voice picker.** Let the user pick from the standard ElevenLabs voice list in Settings; pass via `overrides.tts.voiceId`.

## 4. Tool-call quality & safety

The dispatcher works but lacks the guardrails best-in-class agents ship with.

- **Per-tool input schemas.** Today every tool advertises `args: { properties: {}, required: [] }` to ElevenLabs — the LLM has to guess fields from the description string. Define real JSON schemas per tool in `agent-sync.ts` so the model picks the right keys/enums and we get server-side rejection of bad shapes.
- **`needsApproval` on destructive tools.** Mark `delete_*`, `admin_grant_role`, `admin_end_trial`, `admin_override_subscription` as requiring spoken confirmation via the ElevenLabs `confirmation_required` flag (instead of relying only on prompt instructions).
- **Idempotency keys.** Add an optional `client_request_id` per tool call; dedupe on the server to prevent double-creates when the agent retries on transient timeouts.
- **Rate limiting per user.** A simple `pg`-backed token bucket on `agent-tools` to stop runaway loops (LLM hallucinations can call the same tool 50× in a session).
- **Structured errors.** Return `{ ok:false, code, message, hint }` instead of free-form `error` strings so the agent can self-correct ("date must be ISO 8601").

## 5. Observability

We're flying blind on agent behavior in production.

- **`voice_tool_calls` audit table.** Log every dispatch: tool, user_id, args (hashed/redacted for vault), latency_ms, ok, error_code, conversation_id. Surface in `/admin/audit` with filters.
- **Admin "Voice usage" tab.** Top tools, error rate, p50/p95 latency, calls per user, total minutes (pulled from ElevenLabs `GET /v1/convai/conversations`).
- **ElevenLabs conversation history sync.** Nightly cron pulls transcripts via API into `voice_conversations` so the admin can replay sessions for QA.
- **Per-user cost meter.** ElevenLabs returns minutes per conversation; multiply by plan rate and show on `/billing`.

## 6. Cross-feature integrations the agent should own

These platform features exist but aren't exposed to voice.

- **Google Calendar two-way.** Add `sync_appointment_to_google(id)` and `pull_google_events(range)` tools so the user can say "pull my Google events into this week".
- **Trash management.** `list_trash`, `restore_item(kind,id)`, `empty_trash` — the Trash route exists, voice can't reach it.
- **Family & sharing.** `list_family_members`, `invite_family_member(email)`, `assign_task_to(member, task_id)`.
- **Vault unlock by voice PIN** (with re-prompt + lockout). Today vault notes need explicit `include_private` but there's no unlock flow.
- **Export-on-demand.** `email_me_pdf_report()` — generates the existing one-page export and emails it via Resend.
- **Search.** `search(query, kinds[])` mirroring the command-palette `searchAll` so the user can say "find anything about Comcast".

## 7. Reliability & test depth

- **Live voice-script CI.** Extend `scripts/verify-agent-tools.ts` with a synthetic ElevenLabs conversation: start a session via `conversation/token`, send scripted text turns through the WS, assert tool calls fire. Catches prompt regressions, not just dispatcher regressions.
- **Schema-drift check in CI.** Compare deployed agent's `tool_ids` to `DISPATCHER_TOOLS` and fail the PR if it would orphan or rename a tool.
- **Per-tool latency budget.** Alert if p95 of any tool > 800ms (voice perception threshold).
- **Recover-from-failure prompt rule.** Add to system prompt: "If a tool returns ok:false, briefly explain the error and offer to retry or alternative — never invent success."

---

## Suggested rollout order

| Tier | Items | Why first |
| --- | --- | --- |
| **T1 (week 1)** | §4 per-tool schemas + needsApproval + structured errors; §5 audit table + admin tab; §3 live transcript + barge-in | Quality + observability foundation — needed before adding more surface area. |
| **T2 (week 2)** | §2 daily brief, conflict detection, suggest_next_actions; §6 search, trash, family | Highest user-visible wins; agent starts to feel proactive. |
| **T3 (week 3)** | §1 long-term memory + post-call summaries; §6 Google two-way + email report; §3 voice picker + multi-language | Differentiation features. |
| **T4 (week 4)** | §2 push reminders; §7 live voice CI + drift check + latency SLOs | Production hardening. |

## Technical notes

- Per-tool schemas: ElevenLabs supports nested `request_body_schema.properties.args.properties` — emit one shape per tool from a single source of truth in `agent-sync.ts` so the dispatcher and registry can't drift.
- `needsApproval` maps to ElevenLabs `tool_config.confirmation_required: true` on the tool registry POST.
- Post-call webhook: `POST https://api.elevenlabs.io/v1/convai/agents/{id}` with `platform_settings.webhooks.post_call_webhook_url` pointing at a new `/api/public/agent-postcall` route (HMAC-verified via `ELEVENLABS_WEBHOOK_SECRET`).
- Long-term memory injection: read top-N `user_memories` rows in `getElevenLabsToken` and pass as `dynamicVariables.memory_brief` (keep under 2KB to fit context).
- Rate limit: a `voice_rate_limits(user_id, window_start, count)` row with `ON CONFLICT DO UPDATE` + 60/min cap is plenty.

This roadmap takes the agent from "complete CRUD bot" to a true voice-native assistant: proactive, observable, multilingual, durable across sessions, and safe by default.
