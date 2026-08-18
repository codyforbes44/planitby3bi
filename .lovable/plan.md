# Ally surrender: add pickup details + real call-handling capabilities

## What you asked for
1. Add the pickup address and "key is in the cup holder" detail to the scheduled Ally Financial surrender call.
2. Make sure the assistant follows up automatically until the surrender is actually coordinated.
3. Confirm/enable the phone behaviors: understanding attached documents, holding on a call, sending touch-tone (DTMF) key presses, leaving a voicemail, and calling back when something is unresolved.

## Current state (verified)
- The scheduled call exists as a Calls record and an ElevenLabs batch job; the outbound briefing is passed as dynamic variables (`outbound_purpose`, `outbound_contact`, `outbound_documents`) plus optional `first_message`.
- Attached documents already travel with the call: title, cached structured summary, and a signed link — so document understanding is already covered.
- Gap: the agent sync only publishes the system prompt and the platform webhook tools. It never enables ElevenLabs' native phone tools, so today the agent cannot press keypad digits, cannot detect/handle voicemail, and cannot hang up cleanly or stay silent while on hold.
- Gap: there is no retry/follow-up mechanism. If the call reaches an IVR dead end, voicemail, or ends unresolved, nothing schedules another attempt.

## Plan

### 1. Enrich the Ally call briefing
Update the scheduled call's purpose/notes and the outbound briefing so the agent states, unprompted:
- Vehicle: 2016 BMW 428, VIN WBA3V7C52G5A25042, Ally Financial as lienholder.
- Voluntary surrender / hardship, requesting pickup (tow) rather than drop-off.
- Pickup address: 3802 W University Blvd., Durant, OK 74701.
- Key location: in the cup holder; vehicle accessible for tow.
- Ask for: confirmed pickup date/time window, tow vendor name, reference/case number, and what documents Ally needs (title, ID, release letter).
Add a structured `outbound_logistics` variable (address, key location, contact callback number) so the same details are reusable for any future logistics call, not hardcoded to this one.

### 2. Enable native phone capabilities on the agent
Extend the agent sync so every published agent gets ElevenLabs' built-in system tools enabled:
- `end_call` — clean hang-up.
- `play_keypad_touch_tone` (DTMF) — navigate IVR menus and enter account/reference digits.
- `voicemail_detection` — recognize an answering machine and either leave a message or end.
- `skip_turn` — stay quiet while on hold instead of talking over hold music.
- `transfer_to_number` — hand off to the user's own number when a human must take over.
Also raise the agent's max call duration and add hold/IVR guidance to the prompt: wait through hold music, press digits when a menu is read, restate the request to each new person.

### 3. Voicemail script + automatic follow-up
- Add a `voicemail_message` variable to the outbound briefing: who is calling, the account/vehicle, the request, and the callback number (+1 817-533-8844).
- Add a follow-up policy on the call record: if the call ends with no confirmed pickup (voicemail, IVR dead end, "call back later", disconnect), automatically schedule the next attempt (default: +2 business hours, up to 3 attempts, weekdays 9am–5pm in the contact's local time) and log each attempt in the call's notes.
- Follow-ups carry the same documents and briefing, plus a short "this is a follow-up to my earlier call" opener and any reference number captured previously.
- New voice/Slack/email tools: `set_call_followup` and `list_call_followups`, so you can say "stop calling Ally" or "try again tomorrow morning" and it obeys.

### 4. Surface it in the UI
On the Calls page, show attempt count, next scheduled attempt, last outcome, and the captured reference number, with buttons to retry now, reschedule, or stop follow-ups.

## Technical notes
- Files: `src/lib/outbound-calls.server.ts` (logistics + voicemail + follow-up variables), `src/routes/api/public/agent-sync.ts` (native system tools + platform settings), `src/routes/api/public/agent-tools.ts` (follow-up tools, outcome capture), `src/lib/agent-settings.server.ts` (prompt guidance for hold/IVR/voicemail), `src/routes/_authenticated/calls.tsx` (UI).
- Migration: add `attempt_count`, `max_attempts`, `next_attempt_at`, `last_outcome`, `reference_number`, `followup_enabled` to `calls`, with GRANTs and existing RLS pattern (`auth.uid() = user_id`).
- Outcome detection uses the ElevenLabs post-call webhook (a new `/api/public/agent-events` route) so follow-ups trigger from the real call result rather than a guess; a `pg_cron` sweep places any due follow-up attempts.
