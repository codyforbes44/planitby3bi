#!/usr/bin/env bun
/**
 * End-to-end test harness for the ElevenLabs agent dispatcher.
 *
 * Exercises create → read-back → update → complete/status → delete (with
 * soft-delete verification where applicable) for every entity exposed via
 * /api/public/agent-tools, plus admin negative paths.
 *
 * Usage:
 *   AGENT_SYNC_ADMIN_TOKEN=...        # required: HMAC secret for the trusted path
 *                                     # (falls back to ELEVENLABS_TOOL_SECRET)
 *   TEST_USER_ID=<uuid>               # required: a real auth.users.id to act as
 *   TEST_ADMIN_USER_ID=<uuid>         # optional: a user with role=admin (runs admin suite)
 *   TARGET_URL=https://planit-me.lovable.app   # optional, defaults to published
 *   bun scripts/verify-agent-tools.ts
 *
 * Exit code is non-zero if any check fails. Output is a pass/fail matrix.
 */

import { createHmac } from "node:crypto";

const TARGET = (process.env.TARGET_URL ?? "https://planit-me.lovable.app").replace(/\/+$/, "");
const SECRET = process.env.AGENT_SYNC_ADMIN_TOKEN ?? process.env.ELEVENLABS_TOOL_SECRET ?? "";
const USER = process.env.TEST_USER_ID ?? "";
const ADMIN = process.env.TEST_ADMIN_USER_ID ?? "";

if (!SECRET) fail("AGENT_SYNC_ADMIN_TOKEN (or ELEVENLABS_TOOL_SECRET) env var is required");
if (!USER) fail("TEST_USER_ID env var is required");

const ENDPOINT = `${TARGET}/api/public/agent-tools`;

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];

async function call(tool: string, args: Record<string, unknown> = {}, user_id = USER) {
  const body = JSON.stringify({ tool, user_id, args });
  // Trusted path: HMAC over `<timestamp>.<raw body>` inside the server's
  // 5-minute replay window.
  const ts = Math.floor(Date.now() / 1000).toString();
  const sig = createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-tool-signature": sig,
      "x-tool-timestamp": ts,
    },
    body,
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* ignore */ }
  return { status: res.status, json };
}

function assert(cond: any, name: string, detail?: string) {
  results.push({ name, ok: !!cond, detail: cond ? undefined : detail ?? "assertion failed" });
  if (!cond) console.log(`✗ ${name}${detail ? ` — ${detail}` : ""}`);
  else console.log(`✓ ${name}`);
}

async function expectOk(name: string, p: ReturnType<typeof call>) {
  const r = await p;
  const ok = r.status === 200 && r.json?.ok === true;
  assert(ok, name, ok ? undefined : `status=${r.status} body=${JSON.stringify(r.json)}`);
  return r.json?.result;
}

async function expectFail(name: string, p: ReturnType<typeof call>, match?: RegExp) {
  const r = await p;
  const err = r.json?.error ?? "";
  const ok = r.json?.ok === false && (!match || match.test(err));
  assert(ok, name, ok ? undefined : `status=${r.status} body=${JSON.stringify(r.json)}`);
}

function nextDate(days = 1) {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

function tag() {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// ---------- Negative / auth ----------
async function negativeAuth() {
  console.log("\n── negative auth ──");
  const body = JSON.stringify({ tool: "list_priorities", user_id: USER, args: {} });
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", "x-tool-signature": "deadbeef" },
    body,
  });
  assert(res.status === 401, "unsigned/bad-signature request → 401");
}

// ---------- Per-entity cycles ----------
async function cyclePriority() {
  console.log("\n── priorities ──");
  const title = `Priority ${tag()}`;
  const created = await expectOk("create_priority", call("create_priority", { title, due_date: nextDate(2) }));
  const id = created?.id;
  assert(!!id, "create_priority returned id");

  let list = await expectOk("list_priorities (after create)", call("list_priorities"));
  assert(Array.isArray(list) && list.some((p: any) => p.id === id), "priority visible in list");

  await expectOk("update_priority (rename)", call("update_priority", { id, title: `${title} ✎` }));
  list = await expectOk("list_priorities (after update)", call("list_priorities"));
  assert(list?.find((p: any) => p.id === id)?.title?.endsWith("✎"), "priority title updated");

  await expectOk("complete_priority", call("complete_priority", { id }));
  await expectOk("delete_priority (soft)", call("delete_priority", { id }));
  list = await expectOk("list_priorities (after delete)", call("list_priorities"));
  assert(!list?.some((p: any) => p.id === id), "soft-deleted priority hidden from list");
  const all = await expectOk("list_everything (after delete)", call("list_everything"));
  assert(
    !all?.priorities?.some((p: any) => p.id === id),
    "soft-deleted priority hidden from list_everything",
  );
}

async function cycleTask() {
  console.log("\n── tasks ──");
  const title = `Task ${tag()}`;
  const created = await expectOk("create_task", call("create_task", { title, area: "todo", due_date: nextDate(1) }));
  const id = created?.id;
  assert(!!id, "create_task returned id");

  await expectOk("update_task (rename)", call("update_task", { id, title: `${title} ✎` }));
  await expectOk("complete_task", call("complete_task", { id }));

  const list = await expectOk("list_tasks (open only)", call("list_tasks", { area: "todo" }));
  assert(!list?.some((t: any) => t.id === id), "completed task hidden from open list");

  await expectOk("delete_task (soft)", call("delete_task", { id }));
  const after = await expectOk("list_tasks (after delete)", call("list_tasks", { area: "todo" }));
  assert(!after?.some((t: any) => t.id === id), "soft-deleted task hidden from list");
}

// ---------- Create idempotency ----------
async function idempotentCreate() {
  console.log("\n── create idempotency ──");
  const title = `Dupe ${tag()}`;
  const a = await expectOk("create_priority (first)", call("create_priority", { title }));
  const b = await expectOk("create_priority (retry)", call("create_priority", { title }));
  assert(a?.id && b?.id === a.id, "retried create returns the same row instead of duplicating");
  await call("delete_priority", { id: a?.id });
}

async function cycleExpense() {
  console.log("\n── expenses ──");
  const name = `Expense ${tag()}`;
  const created = await expectOk("create_expense", call("create_expense", {
    name, amount: 12.5, category: "Utilities", due_date: nextDate(3),
  }));
  const id = created?.id;
  assert(!!id, "create_expense returned id");

  await expectOk("update_expense (rename)", call("update_expense", { id, name: `${name} ✎` }));
  await expectOk("mark_expense_paid", call("mark_expense_paid", { id, paid: true }));

  await expectOk("delete_expense (soft-archive)", call("delete_expense", { id }));
  const everything = await expectOk("list_everything (post-archive)", call("list_everything"));
  assert(!everything?.expenses?.some((e: any) => e.id === id), "archived expense excluded from snapshot");
}

async function cyclePawn() {
  console.log("\n── pawn items ──");
  const item = `Item ${tag()}`;
  const created = await expectOk("create_pawn_item", call("create_pawn_item", {
    item, amount: 99.99, deadline: nextDate(5),
  }));
  const id = created?.id;
  assert(!!id, "create_pawn_item returned id");

  await expectOk("update_pawn_item (rename)", call("update_pawn_item", { id, item: `${item} ✎` }));
  await expectOk("update_pawn_status (resolved)", call("update_pawn_status", { id, status: "resolved" }));

  await expectOk("delete_pawn_item (soft)", call("delete_pawn_item", { id }));
  const list = await expectOk("list_pawn (post-delete)", call("list_pawn"));
  assert(!list?.some((p: any) => p.id === id), "soft-deleted pawn item hidden from list");
}

async function cycleGrocery() {
  console.log("\n── grocery ──");
  const name = `Item ${tag()}`;
  const created = await expectOk("add_grocery_item", call("add_grocery_item", { name, qty: 2, category: "Produce" }));
  const id = created?.id;
  assert(!!id, "add_grocery_item returned id");

  await expectOk("update_grocery_item (qty)", call("update_grocery_item", { id, qty: 5 }));
  await expectOk("mark_grocery_bought", call("mark_grocery_bought", { id }));

  const list = await expectOk("list_grocery (unchecked only)", call("list_grocery"));
  assert(!list?.some((g: any) => g.id === id), "checked grocery item hidden from list");

  await expectOk("remove_grocery_item (hard)", call("remove_grocery_item", { id }));
}

async function cycleAppointment() {
  console.log("\n── appointments ──");
  const title = `Appt ${tag()}`;
  const starts = `${nextDate(1)}T15:00:00Z`;
  const created = await expectOk("create_appointment", call("create_appointment", {
    title, starts_at: starts, location: "Office",
  }));
  const id = created?.id;
  assert(!!id, "create_appointment returned id");

  await expectOk("update_appointment (location)", call("update_appointment", { id, location: "Home" }));
  await expectOk("complete_appointment", call("complete_appointment", { id }));

  await expectOk("delete_appointment (soft)", call("delete_appointment", { id }));
  const list = await expectOk("list_appointments (post-delete)", call("list_appointments"));
  assert(!list?.some((a: any) => a.id === id), "soft-deleted appointment hidden");
}

async function cycleVaultNote() {
  console.log("\n── vault notes ──");
  const created = await expectOk("add_vault_note", call("add_vault_note", { title: `Note ${tag()}`, body: "secret" }));
  const id = created?.id;
  assert(!!id, "add_vault_note returned id");

  await expectOk("update_vault_note", call("update_vault_note", { id, body: "updated secret" }));
  await expectOk("delete_vault_note (soft)", call("delete_vault_note", { id }));
  const list = await expectOk("list_vault_notes (post-delete)", call("list_vault_notes"));
  assert(!list?.some((n: any) => n.id === id), "soft-deleted vault note hidden");
}

async function cycleProfile() {
  console.log("\n── profile ──");
  const before = await expectOk("get_profile", call("get_profile"));
  const tagval = `tester-${Date.now()}`;
  await expectOk("update_profile", call("update_profile", { preferred_name: tagval }));
  const after = await expectOk("get_profile (post-update)", call("get_profile"));
  assert(after?.preferred_name === tagval, "preferred_name updated");
  // restore
  await call("update_profile", { preferred_name: before?.preferred_name ?? "" });
}

async function cycleSchedulingAndPrivacy() {
  console.log("\n── schedule_item + set_item_private ──");
  const created = await expectOk("create_task (schedule target)", call("create_task", { title: `Sched ${tag()}` }));
  const id = created?.id;
  await expectOk("schedule_item (tasks)", call("schedule_item", { kind: "tasks", id, date: nextDate(7) }));
  await expectOk("set_item_private (tasks)", call("set_item_private", { kind: "tasks", id, is_private: true }));
  await call("delete_task", { id });
}

// ---------- Admin gating ----------
async function adminGating() {
  console.log("\n── admin gating ──");
  await expectFail("non-admin → admin_list_users forbidden", call("admin_list_users", { limit: 5 }), /Forbidden/i);

  if (!ADMIN) {
    console.log("  (skipping positive admin suite — set TEST_ADMIN_USER_ID to enable)");
    return;
  }
  await expectOk("admin: admin_overview", call("admin_overview", {}, ADMIN));
  await expectOk("admin: admin_list_users", call("admin_list_users", { limit: 5 }, ADMIN));
  await expectOk("admin: admin_list_audit", call("admin_list_audit", { limit: 5 }, ADMIN));
  await expectOk("admin: admin_list_messages", call("admin_list_messages", { only_open: false }, ADMIN));
}

// ---------- Unknown tool ----------
async function unknownTool() {
  console.log("\n── unknown tool ──");
  await expectFail("unknown tool name → error", call("does_not_exist"), /Unknown tool/i);
}

async function main() {
  console.log(`Target: ${ENDPOINT}`);
  console.log(`User:   ${USER}${ADMIN ? `  Admin: ${ADMIN}` : ""}`);

  await negativeAuth();
  await cyclePriority();
  await cycleTask();
  await cycleExpense();
  await cyclePawn();
  await cycleGrocery();
  await cycleAppointment();
  await cycleVaultNote();
  await cycleProfile();
  await cycleSchedulingAndPrivacy();
  await idempotentCreate();
  await adminGating();
  await unknownTool();

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log(`\n──────── ${passed} passed, ${failed} failed (of ${results.length}) ────────`);
  if (failed) {
    for (const r of results.filter((r) => !r.ok)) console.log(`  ✗ ${r.name} — ${r.detail}`);
    process.exit(1);
  }
}

function fail(msg: string): never {
  console.error(msg);
  process.exit(2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});