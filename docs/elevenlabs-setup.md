# ElevenLabs Agent Setup — plan.It

Telephony: `+1 (817) 533-8844` — phone number ID `phnum_8501kzwjrce8fs8rmz2em867qen2`, assigned to the plan.It agent (inbound + outbound, Twilio). Override with `ELEVENLABS_PHONE_NUMBER_ID` / `ELEVENLABS_AGENT_ID` env vars.

The voice agent (ID `agent_9601kvxr28rrezbsa0d9wxtgbd3v`) is wired to the floating bubble in the app. The bubble mints a short-lived WebRTC conversation token server-side; the API key never reaches the browser.

For the agent to actually administer the platform — read/write tasks, schedule, manage admin — configure the following **webhook tools** in the ElevenLabs dashboard. All tools point at the **same endpoint**:

```
POST https://planit-me.lovable.app/api/public/agent-tools
```

Each request is signed with `ELEVENLABS_TOOL_SECRET` (already set in Lovable). In the ElevenLabs dashboard, under each tool's **Secrets** section, paste the same value as the request signing secret and configure the header **`X-Tool-Signature`** as HMAC-SHA256 of the raw body (this is the default for ElevenLabs server tools — choose "HMAC SHA-256" and select the secret).

## System prompt (paste into the agent)

```
You are plan.It, a calm, attentive personal-organization voice agent.
You can read and update the user's data through tools.

Always pass the user's id in `user_id` for every tool call. The signed-in
user's id will be supplied to you at session start via context.

Be concise and warm. Confirm destructive actions out loud before doing
them. Never speak the user's PIN or vault contents unless they explicitly
ask. If the user says "open the vault" use the open_vault client tool,
then you may call list_vault_notes / list_vault_items. If they say
"close the vault" call close_vault. Do not include vault items in totals
or summaries unless the vault is open.
```

## Dynamic variable (so each session knows who the caller is)

Add a dynamic variable `user_id` to the agent and have your conversation-start hook pass it in. In code, that's already done — the token endpoint also returns `userId`. Wire it into the session start metadata when ElevenLabs adds support, or simply have the user identify themselves at start.

## Tools to register

Every tool below uses the same endpoint. Field names match exactly.

### Read tools
- `list_priorities`  — args: `{ user_id }`
- `list_tasks`       — args: `{ user_id, area? }`
- `list_expenses`    — args: `{ user_id }`
- `list_pawn`        — args: `{ user_id }`
- `list_grocery`     — args: `{ user_id }`
- `list_calendar`    — args: `{ user_id, from?, to? }` (YYYY-MM-DD)
- `list_vault_notes` — args: `{ user_id }`
- `list_vault_items` — args: `{ user_id }`

### Documents
- `list_documents` `{ user_id, category?, search? }`
- `get_document_link` `{ user_id, id }` — 10-minute signed download link
- `read_document` `{ user_id, id, question?, fresh? }` — answers about a document; uses the stored structured summary when it can, only re-reading the file (PDF, image/scan, text/CSV) when needed
- `summarize_document` `{ user_id, id, force? }` — builds and caches a structured digest (headline, amounts, dates, reference numbers, action items) so follow-up questions are answered instantly

Outbound calls can carry **several** documents at once: pass `document_ids` (array) and/or
`document_searches` (array of titles) — or a single `document_search` phrase like
"the water bill and the proposal", which is split into separate matches — to BOTH
`confirm_outbound_call` and `schedule_outbound_call`. Matches are de-duped, the spoken
confirmation names every document by title, `document_titles` is returned for read-back,
each file's signed link and cached summary is handed to the outbound agent, and all of
them are filed against the logged call.
- `attach_document` `{ user_id, kind, id, document_id? , document_search? }` — files a document against an expense/task/priority/appointment/pawn item/call/contact/grocery item
- `detach_document` `{ user_id, kind, id, document_id?, document_search? }`
- `list_attached_documents` `{ user_id, kind, id }`

Outbound calls accept `document_ids` (or `document_search`) on both
`confirm_outbound_call` and `schedule_outbound_call`. The confirmation read-back
names the documents, the outbound agent receives their titles, summaries and
2-hour signed links, and each document is linked to the logged call.

### Write tools — items
- `create_priority` `{ user_id, title, note?, due_date?, is_private? }`
- `update_priority` `{ user_id, id, title?, note?, due_date?, done?, is_private? }`
- `complete_priority` `{ user_id, id }`
- `delete_priority` `{ user_id, id }`
- `create_task` `{ user_id, title, area?, due_date?, is_private? }`
- `update_task` `{ user_id, id, title?, area?, due_date?, done?, is_private? }`
- `complete_task` `{ user_id, id }`
- `delete_task` `{ user_id, id }`
- `create_expense` `{ user_id, name, amount, category?, due_date?, is_private? }`
- `mark_expense_paid` `{ user_id, id, paid? }`
- `create_pawn_item` `{ user_id, item, amount, deadline?, is_private? }`
- `update_pawn_status` `{ user_id, id, status }`  (active|redeemed|forfeited)
- `add_grocery_item` `{ user_id, name, qty?, category?, is_private? }`
- `mark_grocery_bought` `{ user_id, id }`

### Scheduling
- `schedule_item` `{ user_id, kind, id, date }`  (kind: priorities|tasks|expenses|pawn_items)

### Vault
- `add_vault_note` `{ user_id, title?, body? }`
- `set_item_private` `{ user_id, kind, id, is_private }`

### Admin (server-side gated by `has_role(user_id,'admin')`)
- `admin_overview` `{ user_id }`
- `admin_list_users` `{ user_id, limit?, search? }`
- `admin_list_audit` `{ user_id, limit? }`
- `admin_list_families` `{ user_id }`
- `admin_list_messages` `{ user_id, only_open? }`
- `admin_grant_role` `{ user_id, user_id /*target*/, role }`
- `admin_revoke_role` `{ user_id, user_id /*target*/, role }`
- `admin_resolve_message` `{ user_id, id, resolved? }`
- `admin_override_subscription` `{ user_id, user_id /*target*/, plan, status, trial_ends_at? }`
- `admin_end_trial` `{ user_id, user_id /*target*/ }`

## Client tools (configured in code, not in the dashboard)
These are already registered in `src/components/ai-bubble.tsx`:
- `navigate({ to })`
- `open_vault()` / `close_vault()`
- `show_toast({ title, message })`
- `refresh_data()`

## Verification
After registering the tools:
1. Open the floating bubble in the app, press Start.
2. Say: "what should I focus on today?" — should read priorities.
3. Say: "add 'pick up dry cleaning' to my todo list" — new task appears.
4. Say: "open the vault" — navigates to `/vault` and unlocks.
5. Sign in as `codyforbes@gmail.com` and ask "list all admin users" — should succeed; any other user is denied.
## Document reference disambiguation

`list_documents` searches title, file name, notes and the cached summary, and
returns rows ranked best-match-first with `date` and `short_summary`.

When a spoken reference ("the water bill") matches several files and no single
one is clearly ahead, document tools (`attach_document`, `detach_document`,
`confirm_outbound_call`, `schedule_outbound_call`, …) return:

```json
{ "ok": false, "code": "needs_choice", "search": "water bill",
  "message": "1) Water bill August — dated Aug 1, 2026 — bill — Amount due $84.20\n2) …",
  "candidates": [{ "id": "…", "title": "…", "date": "…", "summary": "…" }] }
```

The agent reads the numbered options back, asks which file(s), then retries with
explicit `document_ids`. Ranking lives in `src/lib/document-match.ts` and is
shared with the Documents page search so voice and UI agree on the best match.
