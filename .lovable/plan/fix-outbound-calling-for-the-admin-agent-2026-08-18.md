# Fix outbound calling for the admin agent

## What I verified just now

- ElevenLabs agent `agent_9601kvxr28rrezbsa0d9wxtgbd3v` ("Jessica") exists and responds (HTTP 200).
- Phone number **+1 817-533-8844** (`phnum_8501kzwjrce8fs8rmz2em867qen2`, Twilio) reports `supports_outbound: true` and `supports_inbound: true`.
- **Mismatch found:** in ElevenLabs that number is currently assigned to a different agent — **"Vivian"** (`agent_5701ky62h9mzft097pgt1wn0yjjf`) — while the app's `agent_assignments` row for codyforbes@gmail.com still pairs it with Jessica (`agent_9601...`).

So the number itself is outbound-capable, but the agent/number pairing the app sends to ElevenLabs no longer matches the platform-side assignment. Calls placed as Jessica from this number can be rejected or answered by the wrong persona, which also puts the scheduled Ally Financial surrender call at risk.

## Plan

1. Reassign +1 817-533-8844 in ElevenLabs to agent `agent_9601kvxr28rrezbsa0d9wxtgbd3v` (Jessica), so platform and app agree. (Alternative, if you want the number to stay with Vivian: point the admin assignment at a different outbound-capable number instead — tell me which you prefer.)
2. Add a preflight check in the outbound call path: before dialing or scheduling, confirm the resolved number exists, is `supports_outbound`, and is assigned to the resolved agent; fail with a clear message instead of a silent bad dial.
3. Add an admin "Verify outbound" action on the agent management screen that runs the same check live and shows agent name, number, provider, and assignment status.
4. Re-validate the pending Ally Financial call (Tue Aug 18, 10:00 AM Central) after the reassignment and re-submit it if the batch was created against the stale pairing.

## Technical notes

- Checks use `GET /v1/convai/phone-numbers` and `GET /v1/convai/agents/{id}`; reassignment uses `PATCH /v1/convai/phone-numbers/{phone_number_id}` with the target `agent_id`. All server-side with `ELEVENLABS_API_KEY`.
- Preflight lives alongside `placeOutboundCall` in `src/lib/outbound-calls.server.ts`; admin UI action added to `src/routes/_authenticated/admin.agents.tsx` via a new server function in `src/lib/admin.functions.ts`.
