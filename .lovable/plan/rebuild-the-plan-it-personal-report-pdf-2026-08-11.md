# Rebuild the plan.It Personal Report PDF

## What's wrong today

Verified in `exportBundle` (`src/lib/data.functions.ts`) and `src/components/export-menu.tsx`:

- **Missing data.** The export pulls priorities, expenses, one-offs, tasks, grocery, areas and vault notes only. It does **not** include Phone calls or Appointments — both are real categories in the app.
- **Deleted items leak in.** Unlike every other list query in the app, `exportBundle` does not filter `deleted_at`, so trashed rows appear in the report and CSV bundle.
- **Newer expense fields are dropped.** The PDF shows only name/amount/due/paid — nothing about recurrence, payment account (name + last 4), reimbursement flag/source/stage, or archived status.
- **Data is silently thrown away.** The single-page layout truncates each section to whatever fits and prints "+N more…", so a report with real volume is incomplete by design.
- **Task areas aren't used.** Tasks show a raw `area` slug instead of the area's real name, and there's no grouping by area.
- **No calls/appointments/profile context**, no date-range framing, no per-section subtotals beyond the top strip.

## The plan

### 1. Complete the data source
Extend `exportBundle` to also return calls and appointments, filter out soft-deleted rows across all tables, include archived expenses (flagged, not hidden), and add the user's profile (name/phone/email) for the report header. Add matching CSV files so the .zip bundle stays in sync with the PDF.

### 2. Redesign the PDF as a multi-page report
Replace the cramped one-pager with a proper document — accuracy over squeezing onto one sheet:

```text
Page 1  Cover / Executive summary
        - Branded header, owner name + contact, generated timestamp
        - KPI cards: open priorities, open tasks, due vs paid expenses,
          awaiting reimbursement, active one-offs, upcoming appointments,
          pending calls, grocery open
        - Financial snapshot: totals by expense category + reimbursement stage
        - Table of contents with page numbers
Page 2+ One section per category, full data, no truncation:
        Priorities · Tasks (grouped by area name) · Appointments ·
        Phone calls · Expenses (recurrence, payment account, reimbursement) ·
        One-offs · Grocery (grouped by aisle) · Vault notes (titles only)
Footer  plan.It · owner · export date · Page X of Y (every page)
```

Design details: brand band and consistent type scale, striped tables with proper column widths, right-aligned money, overdue dates tinted, status chips instead of cryptic single letters (`✓`/`○`/`P`/`D` become "Done"/"Open"/"Paid"/"Due"), section subtotals, and "None." only when a section is genuinely empty.

### 3. Keep privacy behaviour
Continue excluding `is_private` items and never render vault note bodies — titles and updated dates only.

### 4. Verify the output
Generate the PDF, render every page to images, and review each one for clipped text, overlapping elements, column misalignment and blank pages; iterate until clean.

## Technical notes

- `exportBundle` gains `calls`, `appointments`, `profile`; all selects get `.is("deleted_at", null)`; CSV map gains `calls.csv` and `appointments.csv`.
- PDF generation moves out of `export-menu.tsx` into `src/lib/personal-report.ts` (pure builder taking the bundle, returning a jsPDF doc) so the menu component stays thin and the layout is testable.
- Keeps `jspdf` + `jspdf-autotable` (already installed); uses `didDrawPage` for repeated header/footer and `doc.getNumberOfPages()` for "Page X of Y".
- Area slugs map to `task_areas.name` for display.
- No schema changes, no migration.
