
# ElevenLabs Agent — Production Readiness Verification

Goal: prove the voice agent can **create, update, and delete every event type** (priorities, tasks, expenses, pawn items, grocery, appointments, vault notes, profile, scheduling, admin ops) end-to-end, then close any gaps found before release.

## 1. Audit the tool surface (read-only)

Cross-check three sources for drift:

- `src/routes/api/public/agent-tools.ts` — dispatcher switch cases (source of truth for what actually runs).
- `src/routes/api/public/agent-sync.ts` — tool registry + system prompt pushed to ElevenLabs.
- ElevenLabs agent config (live) — fetched via `GET https://api.elevenlabs.io/v1/convai/agents/{id}` using `ELEVENLABS_API_KEY`.

Produce a matrix (entity × {create, read, update, delete, complete, schedule, privacy}) and flag any row where the dispatcher has a case but the registry omits it, or vice versa.

Known gaps to confirm from a quick read of `agent-tools.ts`:

- **Expenses**: `update_expense`, `delete_expense` missing (only `create_expense` + `mark_expense_paid`).
- **Pawn**: no `update_pawn_item` / `delete_pawn_item` (only `create` + `update_pawn_status`).
- **Grocery**: no `update_grocery_item` / `remove_grocery_item` (only `add` + `mark_bought`).
- **Vault notes**: no `update_vault_note` / `delete_vault_note`.
- **Task areas / categories**: no CRUD exposed at all.
- **Calls / chat_messages / contact_messages**: no user-facing tools.

## 2. Fill the CRUD gaps in the dispatcher

For each missing op, add a case to `dispatch()` in `agent-tools.ts` mirroring the existing ownership pattern (`own(...)`, `required(...)`, RLS via service-role + `user_id` filter) and a matching entry in the registry inside `agent-sync.ts`. Target set:

- `update_expense`, `delete_expense`
- `update_pawn_item`, `delete_pawn_item`
- `update_grocery_item`, `remove_grocery_item`
- `update_vault_note`, `delete_vault_note`
- `list_task_areas`, `create_task_area`, `update_task_area`, `delete_task_area`

Soft-delete where the table has `deleted_at` / `archived_at` (tasks, priorities, appointments, expenses); hard-delete otherwise (grocery, pawn, vault).

## 3. Re-sync the agent

After edits, hit `/api/public/agent-sync` (Bearer `AGENT_SYNC_ADMIN_TOKEN`) to push the updated registry + prompt. Verify response reports the new tool count and that the system prompt still references `preferred_name` + admin gating.

## 4. End-to-end test harness

Add `scripts/verify-agent-tools.ts` (run with `bun`) that, for a seeded test user UUID:

1. Loads `ELEVENLABS_TOOL_SECRET`.
2. For every tool in the registry, POSTs a representative payload to `/api/public/agent-tools` with an HMAC `x-tool-signature`.
3. Executes a **create → read-back → update → read-back → delete → read-back** cycle per entity and asserts:
   - 200 + `ok:true`
   - row visible in `list_*` between create and delete
   - row gone (or `deleted_at` set) after delete
4. Runs the admin suite under a second user with `admin` role granted via `admin_grant_role`, then revoked.
5. Confirms negative cases: unsigned request → 401, wrong `user_id` → row not mutated, non-admin calling admin tool → "Forbidden".

Output a pass/fail matrix; non-zero exit on any failure.

## 5. Live voice smoke test (manual, scripted prompts)

Using the in-app AI bubble while signed in as a non-admin, then as `codyforbes@gmail.com`, run a fixed script covering each entity:

```text
"Add a priority called Test, due Friday." → confirm via UI.
"Mark it done." → confirm.
"Delete it." → confirm.
… repeat for task, expense, pawn item, grocery item, appointment, vault note, profile update.
As admin: "List all users", "Grant admin to <uuid>", "Revoke it", "End trial for <uuid>".
```

Record transcript + DB state per step. Any tool-call failure surfaces in `agent-tools` logs (`stack_modern--server-function-logs` / route handler logs) and ElevenLabs conversation history.

## 6. Production checklist (must all be ✅ before release)

- Matrix step 1 has no drift rows.
- Step 4 harness exits 0 against the deployed preview URL.
- Step 5 voice script passes for both roles.
- `AGENT_SYNC_ADMIN_TOKEN`, `ELEVENLABS_TOOL_SECRET`, `ELEVENLABS_API_KEY` present in prod secrets.
- Hourly `pg_cron` sync job (`elevenlabs-agent-sync-hourly`) shows recent successful run in `cron.job_run_details`.
- Admin gating verified: non-admin call to any `admin_*` tool returns `Forbidden`.

## Technical notes

- Dispatcher uses service-role client and enforces ownership solely via `.eq("user_id", user_id)` — every new case MUST keep `own(...)` for tables with `user_id`.
- Registry parameter schemas should mark `id` required for update/delete and include enum hints where the dispatcher uses `required(args.status)` etc.
- Deletes that the UI exposes as soft-delete (trash) must stay soft-delete from the agent so the Trash page still works.
- After registry changes, the agent picks up new tools only after `/agent-sync` succeeds; the hourly cron will self-heal but force one run after deploy.
