import { format, isBefore, startOfToday } from "date-fns";
import type jsPDF from "jspdf";
import type { UserOptions } from "jspdf-autotable";

/* ----------------------------- types ----------------------------- */

type Row = Record<string, any>;

export type ReportBundle = {
  priorities: Row[];
  expenses: Row[];
  pawn: Row[];
  tasks: Row[];
  grocery: Row[];
  areas: Row[];
  vaultNotes: Row[];
  calls: Row[];
  appointments: Row[];
  profile: Row | null;
  user: { email: string | null; id: string };
};

type AutoTable = (doc: jsPDF, opts: UserOptions) => void;

/* --------------------------- options --------------------------- */

export type ReportSectionKey =
  | "priorities"
  | "tasks"
  | "appointments"
  | "calls"
  | "expenses"
  | "pawn"
  | "grocery"
  | "vault";

export const REPORT_SECTIONS: Array<{ key: ReportSectionKey; label: string; hint: string }> = [
  { key: "priorities", label: "Priorities", hint: "Today's ranked focus list" },
  { key: "tasks", label: "Tasks", hint: "Grouped by area" },
  { key: "appointments", label: "Appointments", hint: "Schedule and Google sync state" },
  { key: "calls", label: "Phone calls", hint: "Contacts, purpose, follow ups" },
  { key: "expenses", label: "Expenses", hint: "Amounts, accounts, reimbursement" },
  { key: "pawn", label: "One off's", hint: "Deadlines and amounts" },
  { key: "grocery", label: "Grocery list", hint: "Grouped by aisle" },
  { key: "vault", label: "Vault notes", hint: "Titles always; contents optional" },
];

export type ReportOptions = {
  sections: Record<ReportSectionKey, boolean>;
  /** When true, vault note bodies are printed. Off by default. */
  includeVaultContents: boolean;
  /** Summary charts page (pipeline, categories, completion). */
  includeCharts: boolean;
  /** Cover KPI cards + financial snapshot tables. */
  includeSummary: boolean;
};

export const DEFAULT_REPORT_OPTIONS: ReportOptions = {
  sections: {
    priorities: true,
    tasks: true,
    appointments: true,
    calls: true,
    expenses: true,
    pawn: true,
    grocery: true,
    vault: true,
  },
  includeVaultContents: false,
  includeCharts: true,
  includeSummary: true,
};

/* ----------------------------- theme ----------------------------- */

const BRAND: [number, number, number] = [180, 84, 26];
const INK: [number, number, number] = [26, 24, 22];
const MUTED: [number, number, number] = [122, 116, 110];
const LINE: [number, number, number] = [232, 226, 220];
const TINT: [number, number, number] = [250, 246, 242];
const DANGER: [number, number, number] = [176, 42, 42];
const OK: [number, number, number] = [30, 116, 74];

const MARGIN = 46;
const HEADER_H = 52;
const FOOTER_H = 30;

/* ----------------------------- helpers ----------------------------- */

const num = (v: unknown) => Number(v ?? 0) || 0;
export const money = (v: unknown) =>
  `$${num(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const titleCase = (v: unknown) => {
  const s = dash(v);
  return s === "—" ? s : s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
};

function dateOnly(v: unknown) {
  if (!v) return null;
  const s = String(v);
  return new Date(s.length <= 10 ? `${s}T00:00:00` : s);
}
function fmtDate(v: unknown) {
  const d = dateOnly(v);
  return d && !Number.isNaN(d.getTime()) ? format(d, "MMM d, yyyy") : "—";
}
function fmtDateTime(v: unknown) {
  const d = dateOnly(v);
  return d && !Number.isNaN(d.getTime()) ? format(d, "MMM d, yyyy · h:mm a") : "—";
}
function isOverdue(v: unknown, done: boolean) {
  const d = dateOnly(v);
  return !done && !!d && !Number.isNaN(d.getTime()) && isBefore(d, startOfToday());
}
function sum(rows: Row[], key = "amount") {
  return rows.reduce((a, r) => a + num(r[key]), 0);
}
/** Letter-spaced eyebrow text (helvetica has no tracking control). */
const spaced = (s: string) => s.split("").join(" ");

/* ----------------------------- builder ----------------------------- */

export function buildPersonalReport(
  doc: jsPDF,
  autoTable: AutoTable,
  data: ReportBundle,
  options?: Partial<ReportOptions>,
) {
  const opt: ReportOptions = {
    ...DEFAULT_REPORT_OPTIONS,
    ...options,
    sections: { ...DEFAULT_REPORT_OPTIONS.sections, ...(options?.sections ?? {}) },
  };
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - MARGIN * 2;
  const now = new Date();
  const stamp = format(now, "yyyy-MM-dd");

  const ownerName =
    data.profile?.preferred_name || data.profile?.full_name || data.user.email || "Personal export";
  const ownerContact = [data.profile?.email || data.user.email, data.profile?.phone]
    .filter(Boolean)
    .join(" · ");

  // Privacy: never export private rows; vault bodies are never rendered.
  const notPrivate = (r: Row) => !r.is_private;
  const priorities = data.priorities.filter(notPrivate);
  const tasks = data.tasks.filter(notPrivate);
  const expenses = data.expenses.filter(notPrivate);
  const pawn = data.pawn.filter(notPrivate);
  const grocery = data.grocery.filter(notPrivate);
  const appointments = data.appointments.filter(notPrivate);
  const calls = data.calls.filter(notPrivate);
  const notes = data.vaultNotes;

  const areaName = new Map<string, string>(data.areas.map((a) => [String(a.slug), String(a.name)]));
  const label = (slug: unknown) => areaName.get(String(slug)) ?? titleCase(slug);

  const activeExpenses = expenses.filter((e) => !e.archived_at);
  const archivedExpenses = expenses.filter((e) => e.archived_at);
  const dueExpenses = activeExpenses.filter((e) => !e.paid);
  const paidExpenses = activeExpenses.filter((e) => e.paid);
  const reimbursable = expenses.filter((e) => e.reimbursable);
  const stageOf = (e: Row) => (e.reimbursed_at ? "reimbursed" : e.submitted_at ? "submitted" : "pending");
  const awaiting = reimbursable.filter((e) => stageOf(e) !== "reimbursed");
  const upcomingAppts = appointments.filter(
    (a) => !a.done && (dateOnly(a.starts_at)?.getTime() ?? 0) >= startOfToday().getTime(),
  );
  const openCalls = calls.filter((c) => c.status !== "done" && c.status !== "completed");

  /* --------- page chrome (drawn on every page at the end) --------- */
  const drawChrome = (pageNo: number, pageCount: number) => {
    doc.setPage(pageNo);
    doc.setFillColor(...BRAND);
    doc.rect(0, 0, pageW, HEADER_H, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("plan.It", MARGIN, 24);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Personal Report", MARGIN, 38);
    doc.setFontSize(8.5);
    doc.text(ownerName, pageW - MARGIN, 24, { align: "right" });
    doc.text(format(now, "MMM d, yyyy 'at' h:mm a"), pageW - MARGIN, 38, { align: "right" });

    const fy = pageH - FOOTER_H;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.line(MARGIN, fy + 4, pageW - MARGIN, fy + 4);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(`plan.It · ${ownerName}`, MARGIN, fy + 17);
    doc.text(`Exported ${stamp}`, pageW / 2, fy + 17, { align: "center" });
    doc.text(`Page ${pageNo} of ${pageCount}`, pageW - MARGIN, fy + 17, { align: "right" });
    doc.setTextColor(...INK);
  };

  const bodyTop = HEADER_H + 26;
  const bodyBottom = pageH - FOOTER_H - 8;
  const lastY = () => (doc as any).lastAutoTable?.finalY ?? bodyTop;

  /* ---------------------------- cover ---------------------------- */
  let y = bodyTop;
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND);
  doc.text(spaced("PERSONAL ORGANIZATION EXPORT"), MARGIN, y);
  y += 30;
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.text("Personal Report", MARGIN, y);
  y += 20;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(ownerContact || "—", MARGIN, y);
  y += 12;
  doc.setDrawColor(...BRAND);
  doc.setLineWidth(1.6);
  doc.line(MARGIN, y, MARGIN + 54, y);
  y += 26;

  // KPI cards — 4 across, 2 rows
  const kpis: Array<[string, string, string?]> = opt.includeSummary
    ? [
    ["Open priorities", `${priorities.filter((p) => !p.done).length}`, `of ${priorities.length}`],
    ["Open tasks", `${tasks.filter((t) => !t.done).length}`, `of ${tasks.length}`],
    ["Expenses due", money(sum(dueExpenses)), `${dueExpenses.length} items`],
    ["Paid this cycle", money(sum(paidExpenses)), `${paidExpenses.length} items`],
    ["Awaiting reimbursement", money(sum(awaiting)), `${awaiting.length} items`],
    ["Active one-off's", money(sum(pawn.filter((p) => p.status === "active"))), `${pawn.filter((p) => p.status === "active").length} items`],
    ["Upcoming appointments", `${upcomingAppts.length}`, `${appointments.length} total`],
    ["Calls to make", `${openCalls.length}`, `${calls.length} total`],
      ]
    : [];
  const cardGap = 12;
  const cardW = (contentW - cardGap * 3) / 4;
  const cardH = 56;
  kpis.forEach(([k, v, sub], i) => {
    const cx = MARGIN + (i % 4) * (cardW + cardGap);
    const cy = y + Math.floor(i / 4) * (cardH + cardGap);
    doc.setFillColor(...TINT);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.roundedRect(cx, cy, cardW, cardH, 6, 6, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(k.toUpperCase(), cx + 10, cy + 16, { maxWidth: cardW - 20 });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...INK);
    doc.text(v, cx + 10, cy + 36);
    if (sub) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(sub, cx + 10, cy + 48);
    }
  });
  if (kpis.length) y += cardH * Math.ceil(kpis.length / 4) + cardGap * (Math.ceil(kpis.length / 4) - 1) + 24;

  // Financial snapshot — expenses by category
  const byCategory = new Map<string, { count: number; due: number; paid: number }>();
  for (const e of activeExpenses) {
    const k = e.category ? titleCase(e.category) : "Uncategorized";
    const cur = byCategory.get(k) ?? { count: 0, due: 0, paid: 0 };
    cur.count += 1;
    if (e.paid) cur.paid += num(e.amount);
    else cur.due += num(e.amount);
    byCategory.set(k, cur);
  }
  const catRows = [...byCategory.entries()]
    .sort((a, b) => b[1].due + b[1].paid - (a[1].due + a[1].paid))
    .map(([k, v]) => [k, String(v.count), money(v.due), money(v.paid), money(v.due + v.paid)]);

  if (opt.includeSummary) {
  sectionTitle("Financial snapshot", y);
  autoTable(doc, {
    ...tableBase(),
    startY: y + 8,
    head: [["Expense category", "Items", "Due", "Paid", "Total"]],
    body: catRows.length ? catRows : [[{ content: "No expenses recorded.", colSpan: 5, styles: { fontStyle: "italic", textColor: MUTED } } as any]],
    foot: catRows.length
      ? [["Total", String(activeExpenses.length), money(sum(dueExpenses)), money(sum(paidExpenses)), money(sum(activeExpenses))]]
      : undefined,
    columnStyles: { 1: { halign: "right", cellWidth: 44 }, 2: { halign: "right", cellWidth: 76 }, 3: { halign: "right", cellWidth: 76 }, 4: { halign: "right", cellWidth: 82 } },
  });
  }

  // Reimbursement snapshot
  if (opt.includeSummary && reimbursable.length) {
    const stages = ["pending", "submitted", "reimbursed"] as const;
    const ry = lastY() + 22;
    sectionTitle("Reimbursement pipeline", ry);
    autoTable(doc, {
      ...tableBase(),
      startY: ry + 8,
      head: [["Stage", "Items", "Amount"]],
      body: stages.map((s) => {
        const rows = reimbursable.filter((e) => stageOf(e) === s);
        return [titleCase(s), String(rows.length), money(sum(rows))];
      }),
      foot: [["Total", String(reimbursable.length), money(sum(reimbursable))]],
      columnStyles: { 1: { halign: "right", cellWidth: 60 }, 2: { halign: "right", cellWidth: 100 } },
    });
  }

  // Reserve the TOC block on the cover; filled in after sections render.
  const tocY = opt.includeSummary ? lastY() + 22 : y;
  const tocAvailable = bodyBottom - tocY > 90;

  /* --------------------------- sections --------------------------- */
  type Sec = { title: string; page: number };
  const toc: Sec[] = [];

  function sectionTitle(t: string, atY: number) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...BRAND);
    doc.text(t, MARGIN, atY);
    doc.setTextColor(...INK);

    // Largest outstanding items — fills the lower half of the charts page.
    sy += panelH2 + 16;
    const dueItems = [...dueExpenses]
      .sort((a, b) => num(b.amount) - num(a.amount))
      .slice(0, 8)
      .map((e) => ({
        label: dash(e.name),
        value: num(e.amount),
        note: `${e.category ? titleCase(e.category) : "Uncategorized"} · due ${fmtDate(e.due_date)}`,
        color: (isOverdue(e.due_date, false) ? DANGER : BRAND) as [number, number, number],
      }));
    const panelH3 = Math.min(bodyBottom - sy, 44 + Math.max(1, dueItems.length) * 32);
    if (panelH3 > 80) {
      const inner4 = panel(
        MARGIN,
        sy,
        contentW,
        panelH3,
        "Largest outstanding expenses",
        dueItems.length
          ? `${dueExpenses.length} unpaid · ${money(sum(dueExpenses))} outstanding · overdue shown in red`
          : "Nothing outstanding — everything is paid",
      );
      if (dueItems.length) hBars(MARGIN + 14, inner4, contentW - 28, dueItems, money);
    }
  }

  function tableBase(): UserOptions {
    return {
      margin: { left: MARGIN, right: MARGIN, top: bodyTop, bottom: FOOTER_H + 12 },
      tableWidth: contentW,
      theme: "striped",
      styles: {
        font: "helvetica",
        fontSize: 8.5,
        cellPadding: 5,
        overflow: "linebreak",
        valign: "middle",
        textColor: INK,
        lineColor: LINE,
        lineWidth: 0.4,
      },
      headStyles: { fillColor: BRAND, textColor: 255, fontStyle: "bold", fontSize: 8.5 },
      alternateRowStyles: { fillColor: TINT },
      footStyles: { fillColor: [243, 237, 231], textColor: INK, fontStyle: "bold" },
    };
  }

  function startSection(title: string, note?: string) {
    doc.addPage();
    toc.push({ title, page: doc.getNumberOfPages() });
    let sy = bodyTop;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(...INK);
    doc.text(title, MARGIN, sy);
    sy += 14;
    if (note) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.text(note, MARGIN, sy);
      sy += 10;
      doc.setTextColor(...INK);
    }
    return sy + 8;
  }

  function emptyNote(atY: number, text: string) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(text, MARGIN, atY + 6);
    doc.setTextColor(...INK);
  }

  /* ------------------------- chart primitives ------------------------- */

  function panel(px: number, py: number, pw: number, ph: number, title: string, sub?: string) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.roundedRect(px, py, pw, ph, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(title, px + 14, py + 20);
    if (sub) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(sub, px + 14, py + 32);
    }
    doc.setTextColor(...INK);
    return py + (sub ? 44 : 32);
  }

  function hBars(
    bx: number,
    by: number,
    bw: number,
    items: Array<{ label: string; value: number; note?: string; color: [number, number, number] }>,
    formatVal: (v: number) => string,
  ) {
    const labelW = 104;
    const valueW = 88;
    const trackX = bx + labelW + 8;
    const trackW = Math.max(40, bw - labelW - valueW - 16);
    const max = Math.max(1, ...items.map((i) => i.value));
    let cy = by;
    for (const it of items) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...INK);
      doc.text(it.label, bx, cy + 8, { maxWidth: labelW });
      doc.setFillColor(...TINT);
      doc.roundedRect(trackX, cy, trackW, 11, 3, 3, "F");
      const w = Math.max(it.value > 0 ? 3 : 0, (it.value / max) * trackW);
      if (w > 0) {
        doc.setFillColor(...it.color);
        doc.roundedRect(trackX, cy, w, 11, 3, 3, "F");
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...INK);
      doc.text(formatVal(it.value), bx + bw, cy + 8.5, { align: "right" });
      if (it.note) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        doc.text(it.note, trackX, cy + 21);
        cy += 32;
      } else {
        cy += 22;
      }
      doc.setTextColor(...INK);
    }
    return cy;
  }

  function donut(
    cx: number,
    cy: number,
    r: number,
    segs: Array<{ label: string; value: number; color: [number, number, number] }>,
    centerTop: string,
    centerSub: string,
  ) {
    const total = segs.reduce((a, s) => a + s.value, 0);
    let angle = -Math.PI / 2;
    if (total <= 0) {
      doc.setFillColor(...TINT);
      doc.circle(cx, cy, r, "F");
    }
    for (const s of segs) {
      if (s.value <= 0) continue;
      const sweep = (s.value / total) * Math.PI * 2;
      const steps = Math.max(2, Math.ceil(sweep / 0.08));
      doc.setFillColor(...s.color);
      for (let i = 0; i < steps; i++) {
        const a0 = angle + (sweep * i) / steps;
        const a1 = angle + (sweep * (i + 1)) / steps + 0.006;
        doc.triangle(
          cx,
          cy,
          cx + Math.cos(a0) * r,
          cy + Math.sin(a0) * r,
          cx + Math.cos(a1) * r,
          cy + Math.sin(a1) * r,
          "F",
        );
      }
      angle += sweep;
    }
    doc.setFillColor(255, 255, 255);
    doc.circle(cx, cy, r * 0.62, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...INK);
    doc.text(centerTop, cx, cy + 1, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    doc.text(centerSub.toUpperCase(), cx, cy + 12, { align: "center" });
    doc.setTextColor(...INK);
  }

  function legend(lx: number, ly: number, segs: Array<{ label: string; value: number; color: [number, number, number] }>) {
    let cy = ly;
    for (const s of segs) {
      doc.setFillColor(...s.color);
      doc.roundedRect(lx, cy - 6, 8, 8, 2, 2, "F");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...INK);
      doc.text(`${s.label} — ${s.value}`, lx + 14, cy + 1);
      cy += 15;
    }
  }

  /* --------------------------- charts page --------------------------- */
  if (opt.includeCharts) {
    let sy = startSection("Summary charts", "Visual snapshot of money and progress");

    const stages = ["pending", "submitted", "reimbursed"] as const;
    const stageColor: Record<string, [number, number, number]> = {
      pending: [201, 128, 44],
      submitted: BRAND,
      reimbursed: OK,
    };
    const stageItems = stages.map((s) => {
      const rows = reimbursable.filter((e) => stageOf(e) === s);
      return {
        label: titleCase(s),
        value: sum(rows),
        note: `${rows.length} item${rows.length === 1 ? "" : "s"}`,
        color: stageColor[s],
      };
    });
    const panelH1 = 148;
    const inner1 = panel(
      MARGIN,
      sy,
      contentW,
      panelH1,
      "Reimbursement pipeline by stage",
      reimbursable.length
        ? `${reimbursable.length} reimbursable · ${money(sum(reimbursable))} total · ${money(sum(awaiting))} outstanding`
        : "No reimbursable expenses flagged yet",
    );
    hBars(MARGIN + 14, inner1, contentW - 28, stageItems, money);
    sy += panelH1 + 16;

    // Expenses by category (top 6, active only)
    const topCats = [...byCategory.entries()]
      .map(([k, v]) => ({ label: k, value: v.due + v.paid, note: `${v.count} item${v.count === 1 ? "" : "s"} · ${money(v.due)} due`, color: BRAND }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    const halfW = (contentW - 16) / 2;
    const panelH2 = 210;
    const inner2 = panel(
      MARGIN,
      sy,
      halfW,
      panelH2,
      "Expenses by category",
      topCats.length ? `Top ${topCats.length} of ${byCategory.size}` : "No active expenses",
    );
    if (topCats.length) hBars(MARGIN + 14, inner2, halfW - 28, topCats, money);

    // Completion donut
    const doneCount = [...priorities, ...tasks].filter((r) => r.done).length;
    const openCount = [...priorities, ...tasks].filter((r) => !r.done).length;
    const segs: Array<{ label: string; value: number; color: [number, number, number] }> = [
      { label: "Open", value: openCount, color: BRAND },
      { label: "Completed", value: doneCount, color: OK },
    ];
    const totalItems = doneCount + openCount;
    const cx2 = MARGIN + halfW + 16;
    const inner3 = panel(
      cx2,
      sy,
      halfW,
      panelH2,
      "Progress across priorities & tasks",
      `${totalItems} tracked item${totalItems === 1 ? "" : "s"}`,
    );
    donut(
      cx2 + halfW * 0.34,
      inner3 + 58,
      50,
      segs,
      totalItems ? `${Math.round((doneCount / totalItems) * 100)}%` : "—",
      "complete",
    );
    legend(cx2 + halfW * 0.62, inner3 + 44, segs);

    // Workload strip
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      `${upcomingAppts.length} upcoming appointment${upcomingAppts.length === 1 ? "" : "s"} · ${openCalls.length} call${openCalls.length === 1 ? "" : "s"} to make · ${grocery.filter((g) => !g.checked).length} grocery item${grocery.filter((g) => !g.checked).length === 1 ? "" : "s"} to buy`,
      cx2 + 14,
      sy + panelH2 - 18,
      { maxWidth: halfW - 28 },
    );
    doc.setTextColor(...INK);
  }

  // --- Priorities ---
  if (opt.sections.priorities) {
    const open = priorities.filter((p) => !p.done);
    let sy = startSection(
      "Priorities",
      `${open.length} open · ${priorities.length - open.length} done · ${priorities.length} total`,
    );
    if (!priorities.length) emptyNote(sy, "No priorities recorded.");
    else
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["#", "Priority", "Note", "Due", "Repeats", "Status"]],
        body: priorities.map((p, i) => [
          String(i + 1),
          dash(p.title),
          dash(p.note),
          fmtDate(p.due_date),
          titleCase(p.recurrence),
          p.done ? "Done" : isOverdue(p.due_date, false) ? "Overdue" : "Open",
        ]),
        columnStyles: {
          0: { cellWidth: 24, halign: "right", textColor: MUTED },
          3: { cellWidth: 78 },
          4: { cellWidth: 60 },
          5: { cellWidth: 56, halign: "center" },
        },
        didParseCell: (h) => {
          if (h.section === "body" && h.column.index === 5) {
            const v = String(h.cell.raw);
            if (v === "Overdue") h.cell.styles.textColor = DANGER;
            if (v === "Done") h.cell.styles.textColor = OK;
          }
        },
      });
  }

  // --- Tasks grouped by area ---
  if (opt.sections.tasks) {
    const open = tasks.filter((t) => !t.done);
    let sy = startSection("Tasks", `${open.length} open · ${tasks.length} total · grouped by area`);
    if (!tasks.length) emptyNote(sy, "No tasks recorded.");
    else {
      const groups = new Map<string, Row[]>();
      for (const t of tasks) {
        const k = label(t.area);
        groups.set(k, [...(groups.get(k) ?? []), t]);
      }
      const body: any[] = [];
      for (const [area, rows] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        body.push([
          {
            content: `${area}  ·  ${rows.filter((r) => !r.done).length} open of ${rows.length}`,
            colSpan: 5,
            styles: { fillColor: [240, 232, 224], fontStyle: "bold", textColor: INK },
          },
        ]);
        for (const t of rows)
          body.push([
            dash(t.title),
            dash(t.project),
            fmtDate(t.due_date),
            titleCase(t.recurrence),
            t.done ? "Done" : isOverdue(t.due_date, false) ? "Overdue" : "Open",
          ]);
      }
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Task", "Project", "Due", "Repeats", "Status"]],
        body,
        columnStyles: { 1: { cellWidth: 96 }, 2: { cellWidth: 78 }, 3: { cellWidth: 60 }, 4: { cellWidth: 56, halign: "center" } },
        didParseCell: (h) => {
          if (h.section === "body" && h.column.index === 4) {
            const v = String(h.cell.raw);
            if (v === "Overdue") h.cell.styles.textColor = DANGER;
            if (v === "Done") h.cell.styles.textColor = OK;
          }
        },
      });
    }
  }

  // --- Appointments ---
  if (opt.sections.appointments) {
    let sy = startSection(
      "Appointments",
      `${upcomingAppts.length} upcoming · ${appointments.length} total`,
    );
    if (!appointments.length) emptyNote(sy, "No appointments scheduled.");
    else
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Appointment", "When", "Location", "Repeats", "Synced", "Status"]],
        body: appointments.map((a) => [
          dash(a.title),
          a.all_day ? `${fmtDate(a.starts_at)} (all day)` : fmtDateTime(a.starts_at),
          dash(a.location),
          a.recurrence === "none" ? "One time" : `${titleCase(a.recurrence)}${num(a.recur_interval) > 1 ? ` ×${a.recur_interval}` : ""}`,
          a.google_event_id ? "Google" : "—",
          a.done ? "Done" : "Scheduled",
        ]),
        columnStyles: { 1: { cellWidth: 108 }, 3: { cellWidth: 68 }, 4: { cellWidth: 48, halign: "center" }, 5: { cellWidth: 56, halign: "center" } },
      });
  }

  // --- Phone calls ---
  if (opt.sections.calls) {
    let sy = startSection("Phone calls", `${openCalls.length} to make · ${calls.length} total`);
    if (!calls.length) emptyNote(sy, "No calls logged.");
    else
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Contact", "Phone", "Purpose", "Scheduled", "Follow up", "Status"]],
        body: calls.map((c) => [
          dash(c.contact_name),
          dash(c.phone),
          dash(c.purpose),
          fmtDateTime(c.scheduled_at),
          fmtDateTime(c.follow_up_at),
          titleCase(c.disposition || c.status),
        ]),
        columnStyles: { 1: { cellWidth: 78 }, 3: { cellWidth: 92 }, 4: { cellWidth: 92 }, 5: { cellWidth: 58, halign: "center" } },
      });
  }

  // --- Expenses ---
  if (opt.sections.expenses) {
    let sy = startSection(
      "Expenses",
      `${dueExpenses.length} due (${money(sum(dueExpenses))}) · ${paidExpenses.length} paid (${money(sum(paidExpenses))})${archivedExpenses.length ? ` · ${archivedExpenses.length} archived` : ""}`,
    );
    if (!expenses.length) emptyNote(sy, "No expenses recorded.");
    else
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Expense", "Category", "Amount", "Due", "Repeats", "Payment account", "Reimbursement", "Status"]],
        body: expenses.map((e) => [
          dash(e.name),
          e.category ? titleCase(e.category) : "—",
          money(e.amount),
          fmtDate(e.due_date),
          titleCase(e.recurrence),
          [e.payment_account_name, e.payment_account_last4 ? `••${e.payment_account_last4}` : null]
            .filter(Boolean)
            .join(" ") || "—",
          e.reimbursable
            ? `${titleCase(stageOf(e))}${e.reimburse_from ? ` · ${e.reimburse_from}` : ""}`
            : "—",
          e.archived_at ? "Archived" : e.paid ? "Paid" : isOverdue(e.due_date, false) ? "Overdue" : "Due",
        ]),
        foot: [["Total", "", money(sum(expenses)), "", "", "", "", `${expenses.length} items`]],
        styles: { ...(tableBase().styles as any), fontSize: 7.8, cellPadding: 4.4 },
        columnStyles: {
          2: { cellWidth: 58, halign: "right" },
          3: { cellWidth: 66 },
          4: { cellWidth: 50 },
          7: { cellWidth: 48, halign: "center" },
        },
        didParseCell: (h) => {
          if (h.section === "body" && h.column.index === 7) {
            const v = String(h.cell.raw);
            if (v === "Overdue") h.cell.styles.textColor = DANGER;
            if (v === "Paid") h.cell.styles.textColor = OK;
            if (v === "Archived") h.cell.styles.textColor = MUTED;
          }
        },
      });
  }

  // --- One-off's ---
  if (opt.sections.pawn) {
    const active = pawn.filter((p) => p.status === "active");
    let sy = startSection(
      "One off's",
      `${active.length} active (${money(sum(active))}) · ${pawn.length} total`,
    );
    if (!pawn.length) emptyNote(sy, "No one-off items.");
    else
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Item", "Amount", "Deadline", "Status"]],
        body: pawn.map((p) => [
          dash(p.item),
          money(p.amount),
          fmtDate(p.deadline),
          titleCase(p.status),
        ]),
        foot: [["Total", money(sum(pawn)), "", `${pawn.length} items`]],
        columnStyles: { 1: { cellWidth: 86, halign: "right" }, 2: { cellWidth: 92 }, 3: { cellWidth: 76, halign: "center" } },
        didParseCell: (h) => {
          if (h.section === "body" && h.column.index === 2 && String(h.cell.raw) !== "—") {
            const raw = pawn[h.row.index];
            if (raw && isOverdue(raw.deadline, raw.status !== "active")) h.cell.styles.textColor = DANGER;
          }
        },
      });
  }

  // --- Grocery grouped by aisle/category ---
  if (opt.sections.grocery) {
    const open = grocery.filter((g) => !g.checked);
    let sy = startSection(
      "Grocery list",
      `${open.length} to buy · ${grocery.length} total${grocery.some((g) => g.est_price) ? ` · est. ${money(sum(grocery, "est_price"))}` : ""}`,
    );
    if (!grocery.length) emptyNote(sy, "Grocery list is empty.");
    else {
      const groups = new Map<string, Row[]>();
      for (const g of grocery) {
        const k = titleCase(g.aisle || g.category || "other");
        groups.set(k, [...(groups.get(k) ?? []), g]);
      }
      const body: any[] = [];
      for (const [aisle, rows] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        body.push([
          {
            content: `${aisle}  ·  ${rows.filter((r) => !r.checked).length} to buy of ${rows.length}`,
            colSpan: 5,
            styles: { fillColor: [240, 232, 224], fontStyle: "bold", textColor: INK },
          },
        ]);
        for (const g of rows)
          body.push([
            dash(g.name),
            `${num(g.qty) || 1}${g.unit ? ` ${g.unit}` : ""}`,
            g.est_price ? money(g.est_price) : "—",
            dash(g.note),
            g.checked ? "In cart" : "To buy",
          ]);
      }
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Item", "Qty", "Est.", "Note", "Status"]],
        body,
        columnStyles: { 1: { cellWidth: 58 }, 2: { cellWidth: 58, halign: "right" }, 4: { cellWidth: 58, halign: "center" } },
      });
    }
  }

  // --- Vault notes (titles only) ---
  if (opt.sections.vault) {
    const withBodies = opt.includeVaultContents;
    let sy = startSection(
      "Vault notes",
      withBodies
        ? `${notes.length} notes · contents included — handle this file carefully`
        : `${notes.length} notes · titles only, contents excluded`,
    );
    if (!notes.length) emptyNote(sy, "No notes saved.");
    else if (withBodies)
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Note", "Contents", "Last updated"]],
        body: notes.map((n) => [
          dash(n.title || "Untitled"),
          dash(String(n.body ?? "").trim() || "—"),
          fmtDate(n.updated_at),
        ]),
        columnStyles: { 0: { cellWidth: 118, fontStyle: "bold" }, 2: { cellWidth: 84 } },
      });
    else
      autoTable(doc, {
        ...tableBase(),
        startY: sy,
        head: [["Note", "Created", "Last updated"]],
        body: notes.map((n) => [
          dash(n.title || "Untitled"),
          fmtDate(n.created_at),
          fmtDate(n.updated_at),
        ]),
        columnStyles: { 1: { cellWidth: 108 }, 2: { cellWidth: 108 } },
      });
  }

  /* ------------------------- TOC on cover ------------------------- */
  if (tocAvailable && toc.length) {
    doc.setPage(1);
    sectionTitle("Contents", tocY);
    let ty = tocY + 18;
    doc.setFontSize(9.5);
    for (const s of toc) {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...INK);
      doc.text(s.title, MARGIN + 4, ty);
      const w = doc.getTextWidth(s.title);
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.5);
      doc.line(MARGIN + 10 + w, ty - 2, pageW - MARGIN - 24, ty - 2);
      doc.setFont("helvetica", "bold");
      doc.text(String(s.page), pageW - MARGIN, ty, { align: "right" });
      ty += 15;
    }
  }

  /* --------------------------- chrome + meta --------------------------- */
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) drawChrome(p, pages);

  doc.setProperties({
    title: `plan.It Personal Report — ${stamp}`,
    subject: "Personal organization export",
    author: ownerName,
    creator: "plan.It",
    keywords: "plan.It, report, priorities, tasks, appointments, calls, expenses, reimbursement, grocery, vault",
  });

  return { fileName: `planit-report-${stamp}.pdf`, pages };
}
