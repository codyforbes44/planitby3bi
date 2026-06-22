# Plan

Three coordinated workstreams.

---

## 1. ElevenLabs voice agent (replaces text assistant)

### Connection
- Agent ID `agent_8301kvp6xaayemebqz9bnwevrq56` stored as `VITE_ELEVENLABS_AGENT_ID` env (publishable) and referenced from the client.
- `ELEVENLABS_API_KEY` already present — used server-side only to mint a conversation token.
- Server route `/api/elevenlabs/token` (POST, auth-gated via `requireSupabaseAuth`) returns `{ token }` from `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=...` so the key never reaches the browser.
- Client uses `@elevenlabs/react`'s `useConversation` with `connectionType: "webrtc"` and `conversationToken`.

### Tool-calling bridge
The ElevenLabs agent does not have direct DB access. We expose **server-side webhook tools** the agent can call (configured in the ElevenLabs dashboard) plus **client tools** for in-app navigation.

**Server tool endpoint** — `POST /api/public/agent-tools` (under `/api/public/*` so ElevenLabs can reach it without Lovable auth). Security model:
- HMAC-signed: ElevenLabs dashboard configures a shared `ELEVENLABS_TOOL_SECRET`; every request carries `X-Tool-Signature` (HMAC-SHA256 of body). Reject mismatched signatures.
- Caller passes `user_id` in tool args; the handler loads that user, fetches their roles, and dispatches to one of these tools:
  - `list_priorities`, `list_tasks`, `list_expenses`, `list_pawn`, `list_grocery`, `list_calendar`, `list_vault_notes`
  - `create_task`, `update_task`, `complete_task`, `delete_task`
  - `create_priority`, `update_priority`, `complete_priority`
  - `create_expense`, `mark_expense_paid`
  - `create_pawn_item`, `update_pawn_status`
  - `add_grocery_item`, `mark_grocery_bought`
  - `schedule_item` (sets `due_date` on any owned item or creates a calendar entry)
  - `add_vault_note`, `list_vault_notes`, `set_item_private` (toggles `is_private`)
  - Admin tools (gated by `has_role(user_id, 'admin')`): `admin_list_users`, `admin_grant_role`, `admin_revoke_role`, `admin_resolve_message`, `admin_force_signout`, `admin_list_audit`
- All writes use the service role client AFTER verifying the acting user owns the row (or is admin), and write an `admin_audit_log` row for any admin action.

**Client tools** registered on `useConversation`:
- `navigate({ to })` — router.navigate to any app route
- `open_vault()`, `close_vault()`
- `show_toast({ title, message })`
- `refresh_data()` — invalidates TanStack Query caches

### Voice surface
- Delete `src/routes/_authenticated/assistant.tsx` and `/api/chat.ts`.
- The voice agent lives inside the new floating bubble (see §3) — no dedicated page. Bubble expands into a panel with mic visualizer, live transcript, agent-speaking indicator, mute/end controls.

### Verification
After build: open bubble → start session → speak "what's due today" (read), "add buy milk to grocery" (write), "make me an admin" (denied for non-admin, allowed for codyforbes@gmail.com), confirm audit row appears. Screenshot via Playwright.

---

## 2. Vault feature

### Schema migration
- New table `vault_notes(id, user_id, title, body, created_at, updated_at)` — RLS scoped to `auth.uid()`, GRANTs to authenticated + service_role.
- Add `is_private boolean default false` to: `priorities`, `tasks`, `expenses`, `pawn_items`, `grocery_items`.
- No schema change to `calendar` (calendar derives from tasks/expenses/pawn).

### Visibility rule ("only integrated when Vault is visible")
Single source of truth: a `useVaultVisible()` Zustand store (`src/stores/vault.ts`) — `true` only while the user is on `/vault` route AND the vault is unlocked in this session.

Every list query, total, Today view, AI agent context, and export uses:
```ts
const vaultVisible = useVaultVisible();
.from('tasks').select('*').match(vaultVisible ? {} : { is_private: false })
```
- Wrap existing queries in `src/routes/_authenticated/*.tsx` (today, priorities, tasks, expenses, pawn, grocery, calendar, history) to filter `is_private = false` when vault hidden.
- Expense totals, pawn deadlines, priority counts: recomputed from the filtered set, so private rows literally don't exist to the rest of the app.
- Server tool endpoint (§1) inspects an `include_vault` arg — only set when the voice agent is invoked from the `/vault` route (client tools pass current route).

### Vault route
- New `/vault` route, gated by a session-only PIN/passphrase prompt (stored hashed in `profiles.vault_pin_hash`, optional — first visit lets user set one; "Skip lock" allowed).
- Page sections: **Private Notes** (CRUD on `vault_notes`), **Private Items** (cross-section list of all `is_private = true` rows grouped by type with totals).
- Add "Mark private" toggle on every existing item editor (task/priority/expense/pawn/grocery) — moves it into Vault scope.
- Leaving `/vault` flips `useVaultVisible()` to `false` and invalidates all queries so private rows disappear immediately.

### Sidebar
Add `/vault` entry with lock icon, sits below Settings.

---

## 3. Floating AI bubble (global)

### Component
`src/components/ai-bubble.tsx` — fixed bottom-right (above mobile bottom-nav), 56px circular button with mic icon (generated brand mark, not Sparkles). Mounts inside `_authenticated/route.tsx` so it appears on every authed page, hidden on `/auth` and public marketing routes.

### States
- **Closed**: bubble with subtle pulse when agent has a notification.
- **Open**: 380×520 panel anchored to bubble (full-sheet on mobile <640px) with:
  - Header: agent name + live status ("Connected · Listening", "Speaking…", "Disconnected")
  - Big mic button (start/stop session)
  - Live partial transcript + last 6 turns (user/agent bubbles)
  - Mute, volume, end-call controls
  - Tool-call activity feed (collapsed, expandable) — shows "Created task: Buy milk" etc.

### Nav cleanup
- Remove "Assistant" link from `src/components/app-sidebar.tsx` and `src/components/bottom-nav.tsx`.
- Delete `assistant.tsx` route.

---

## Technical details

### New files
- `src/lib/elevenlabs.functions.ts` — `getConversationToken` server fn
- `src/routes/api/public/agent-tools.ts` — HMAC-verified tool dispatcher
- `src/lib/agent-tools/{read,write,admin}.ts` — tool implementations using `supabaseAdmin`
- `src/components/ai-bubble.tsx` + `src/components/voice-panel.tsx`
- `src/stores/vault.ts` — Zustand visibility flag
- `src/routes/_authenticated/vault.tsx` + `src/components/vault/{notes-list,private-items.tsx,pin-prompt.tsx}`
- `src/hooks/use-vault-filter.ts` — wraps queries with `is_private` filter
- Migration: `vault_notes` table + `is_private` columns + GRANTs + RLS

### Edits
- `src/routes/_authenticated/route.tsx` — mount `<AiBubble />`
- `src/components/app-sidebar.tsx`, `bottom-nav.tsx` — remove Assistant, add Vault
- All list routes (today, priorities, tasks, expenses, pawn, grocery, calendar, history) — apply vault filter
- Item editors — add "Private" toggle

### Deletes
- `src/routes/_authenticated/assistant.tsx`
- `src/routes/api/chat.ts`

### Secrets
- `VITE_ELEVENLABS_AGENT_ID` — publishable, hardcoded constant fine (or env)
- `ELEVENLABS_TOOL_SECRET` — will request via `add_secret` after you confirm; you'll paste the same value into the ElevenLabs dashboard for each webhook tool

### Out of scope
- I will NOT auto-configure tools in the ElevenLabs dashboard — that requires manual setup in your ElevenLabs UI. I'll provide the exact tool schemas (JSON), endpoint URL, and signing instructions in a `docs/elevenlabs-setup.md` file you paste in.
- No Resend wiring this turn (still pending your earlier approval).

---

## Open question I'll need at build time
The `ELEVENLABS_TOOL_SECRET` value — I'll request via `add_secret` after the plan is approved, and you'll mirror it into each ElevenLabs webhook tool's "Secret" field.
