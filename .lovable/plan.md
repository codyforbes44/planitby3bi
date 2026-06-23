## Goal

Let the user tag any new entry (Priority, Task/To-do, Expense, One Off, Grocery item, Call) as a **Vault** item during entry, and make sure those tagged items behave exactly like normal entries — only they live under the private Vault and are hidden everywhere else until the Vault is unlocked.

The DB already supports this: every relevant table has an `is_private` column. What's missing is (a) UI to set the flag on entry/edit, (b) server functions accepting the flag, and (c) full-feature lists inside `/vault` instead of the current "move out" stub.

## Plan

### 1. Server functions — accept `is_private`

In `src/lib/data.functions.ts`, extend the input validators and inserts/updates for:

- `createPriority`, `updatePriority`
- `upsertExpense`
- `upsertPawn`
- `upsertTask`
- `upsertCall`
- `upsertGroceryItem`

Add an optional `is_private: boolean` field; default `false` on insert; pass through on update so a user can move an item into or out of the Vault by toggling it in the edit dialog.

Also add `calls` to `listVaultItems` in `src/lib/vault.functions.ts` so private calls show up under the Vault page, and extend the `ItemKind` enum used by `setItemPrivate` to include `calls` and `grocery_items` (already there).

### 2. Vault scope — let lists fetch private rows

Add a single optional `private?: boolean` argument to each existing list server fn (`listPriorities`, `listTasks`, `listExpenses`, `listPawn`, `listGroceryItems`, `listCalls`). When `true`, filter `eq("is_private", true)` instead of `false`. Default stays `false`, so every existing call site keeps current behavior — Vault items remain hidden from Today, Calendar, Dashboard, exports, totals, and AI agent reads.

### 3. UI toggle on every entry form

Add a single shared "Save to Vault (private)" switch to the edit dialog of:

- Priorities (`/priorities`)
- Tasks (`/house`, `/business`, `/todo`, `/area/$slug`)
- Expenses (`/expenses`)
- One Off's (`/pawn`)
- Grocery (`/grocery`)
- Calls (`/calls`)

The control is a small `Switch` with a `Lock` icon, wired into the existing `Draft` state. On save it sends `is_private` to the server fn. On edit it pre-fills from the row, so toggling off moves an item out of the Vault and toggling on moves it in.

### 4. Vault page — full feature parity

Replace the compact "ItemGroup" stub in `src/routes/_authenticated/vault.tsx` with the same rich list components used on the normal pages, mounted in "private mode":

- Reuse `PrioritiesList`, `TasksList`, `ExpensesList`, `PawnList`, `GroceryList`, `CallsList` by extracting each page's body into a reusable component that takes a `scope: "main" | "vault"` prop. The prop selects the query key (`["priorities", "vault"]` vs `["priorities"]`) and the `private` argument passed to the list server fn.
- Inside `/vault`, render those components in tabs (Priorities · Tasks · Expenses · One Off's · Grocery · Calls · Notes) so users get the same search, sort, filter, range, edit dialog, recurrence, bulk delete, drag-reorder, toggle done/paid, status menus, and tap-to-dial they have outside the Vault.
- New items created from inside the Vault default `is_private = true` (scope-aware default in the edit dialog).
- Keep the existing Notes section and the Lock/PIN gate untouched.

### 5. Cache + visibility rules (unchanged invariants, re-verified)

- Today, Calendar, Dashboard, Export, Range queries, AI agent tools already filter `is_private = false` — keep that.
- `onAuthStateChange` and route invalidation already refresh queries; the new `["…","vault"]` keys piggyback on that.
- Vault stays session-only: `useVault.unlock()` flips on mount of `/vault`, off on unmount, so navigating away re-hides everything.

## Technical notes

- No database migration needed — `is_private` already exists on `priorities`, `expenses`, `pawn_items`, `tasks`, `grocery_items`, `calls`.
- `setItemPrivate` already supports moving any owned item in/out of the Vault, so the toggle on the edit dialog can reuse it for existing rows; for new rows the upsert/create fn carries `is_private` directly.
- Bulk delete already includes `calls`; no change there.
- Files touched: `src/lib/data.functions.ts`, `src/lib/vault.functions.ts`, `src/routes/_authenticated/{priorities,expenses,pawn,grocery,calls,house,business,todo,area.$slug,vault}.tsx`, plus small shared `VaultToggle` component under `src/components/`.