import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Download, FileText, FileArchive } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { exportBundle } from "@/lib/data.functions";
import { buildPersonalReport, type ReportBundle } from "@/lib/personal-report";
import { toast } from "sonner";
import { format } from "date-fns";

export function ExportMenu() {
  const get = useServerFn(exportBundle);

  async function downloadCsv() {
    const data = await get({});
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    for (const [name, content] of Object.entries(data.csv)) zip.file(name, content as string);
    const blob = await zip.generateAsync({ type: "blob" });
    triggerDownload(blob, `atelier-${format(new Date(), "yyyy-MM-dd")}.zip`);
    toast.success("CSV bundle downloaded");
  }

  async function downloadPdf() {
    const data = await get({});
    const { default: jsPDF } = await import("jspdf");
    const autoTable = (await import("jspdf-autotable")).default;

    // Single-page Letter portrait, looser 2-column layout for readability.
    const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
    const pageW = doc.internal.pageSize.getWidth();   // ~612
    const pageH = doc.internal.pageSize.getHeight();  // ~792
    const margin = 36;
    const contentW = pageW - margin * 2;
    const gutter = 20;
    const colW = (contentW - gutter) / 2;
    const brand: [number, number, number] = [180, 84, 26];
    const muted: [number, number, number] = [110, 110, 110];
    const today = new Date();
    const generatedAt = format(today, "MMM d, yyyy 'at' h:mm a");
    const fileStamp = format(today, "yyyy-MM-dd");
    const userLabel = data.user?.email ?? "Personal export";

    const money = (n: unknown) =>
      `$${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

    const pub = {
      priorities: data.priorities.filter((p: any) => !p.is_private),
      expenses: data.expenses.filter((e: any) => !e.is_private),
      pawn: data.pawn.filter((p: any) => !p.is_private),
      tasks: data.tasks.filter((t: any) => !t.is_private),
      grocery: data.grocery.filter((g: any) => !g.is_private),
    };
    const totals = {
      expensesDue: pub.expenses.filter((e: any) => !e.paid).reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0),
      expensesPaid: pub.expenses.filter((e: any) => e.paid).reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0),
      pawnActive: pub.pawn.filter((p: any) => p.status === "active").reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0),
      tasksOpen: pub.tasks.filter((t: any) => !t.done).length,
      prioritiesOpen: pub.priorities.filter((p: any) => !p.done).length,
      groceryOpen: pub.grocery.filter((g: any) => !g.checked).length,
    };

    // ---------- Header band ----------
    const headerH = 56;
    doc.setFillColor(brand[0], brand[1], brand[2]);
    doc.rect(0, 0, pageW, headerH, "F");
    // Accent underline
    doc.setFillColor(255, 255, 255);
    doc.setGState(new (doc as any).GState({ opacity: 0.25 }));
    doc.rect(0, headerH - 1, pageW, 1, "F");
    doc.setGState(new (doc as any).GState({ opacity: 1 }));

    // Brand mark
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.text("plan.It", margin, 26);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Personal Report", margin, 42);

    // Right-aligned meta
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(userLabel, pageW - margin, 26, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(`Generated ${generatedAt}`, pageW - margin, 42, { align: "right" });
    doc.setTextColor(0);

    // Stat strip
    const stripY = headerH + 14;
    const stripH = 36;
    doc.setDrawColor(230);
    doc.setFillColor(250, 248, 245);
    doc.roundedRect(margin, stripY, contentW, stripH, 5, 5, "FD");
    const stats: Array<[string, string]> = [
      ["Priorities", `${totals.prioritiesOpen}/${pub.priorities.length} open`],
      ["Tasks", `${totals.tasksOpen}/${pub.tasks.length} open`],
      ["Expenses due", money(totals.expensesDue)],
      ["Paid", money(totals.expensesPaid)],
      ["One Off's", money(totals.pawnActive)],
      ["Grocery", `${totals.groceryOpen}/${pub.grocery.length}`],
      ["Notes", String(data.vaultNotes.length)],
    ];
    const cellW = contentW / stats.length;
    stats.forEach(([label, value], i) => {
      const cx = margin + i * cellW + cellW / 2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(label, cx, stripY + 14, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0);
      doc.text(value, cx, stripY + 28, { align: "center" });
    });

    // ---------- Section renderer ----------
    const footerH = 28;
    const bodyTop = stripY + stripH + 14;
    const bodyBottom = pageH - footerH;
    const bodyH = bodyBottom - bodyTop;
    const colX = [margin, margin + colW + gutter];
    const colCursorY = [bodyTop, bodyTop];

    type Section = {
      title: string;
      head: string[];
      rows: any[][];
      columnStyles?: Record<number, any>;
      empty?: string;
    };

    function renderSection(colIdx: number, s: Section) {
      const x = colX[colIdx];
      let y = colCursorY[colIdx];
      // Title
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(brand[0], brand[1], brand[2]);
      doc.text(s.title, x, y);
      doc.setTextColor(0);
      y += 6;
      if (s.rows.length === 0) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8);
        doc.setTextColor(muted[0], muted[1], muted[2]);
        doc.text(s.empty ?? "None.", x, y + 8);
        doc.setTextColor(0);
        colCursorY[colIdx] = y + 20;
        return;
      }
      // Estimate max rows that fit in remaining column space
      const rowH = 14; // approx at fontSize 8
      const headH = 16;
      const remaining = bodyBottom - (y + headH) - 6;
      const maxRows = Math.max(1, Math.floor(remaining / rowH));
      const truncated = s.rows.length > maxRows;
      const shown = truncated ? s.rows.slice(0, maxRows - 1) : s.rows;
      const body = truncated
        ? [...shown, [{ content: `+${s.rows.length - shown.length} more…`, colSpan: s.head.length, styles: { fontStyle: "italic", textColor: muted, halign: "center" as const } }]]
        : shown;

      autoTable(doc, {
        startY: y + 3,
        margin: { left: x, right: pageW - x - colW },
        tableWidth: colW,
        head: [s.head],
        body,
        theme: "striped",
        styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak", valign: "middle", lineColor: [235, 230, 225], lineWidth: 0.3 },
        headStyles: { fillColor: brand, textColor: 255, fontStyle: "bold", fontSize: 8.5, cellPadding: 4 },
        alternateRowStyles: { fillColor: [250, 248, 245] },
        columnStyles: s.columnStyles,
      });
      colCursorY[colIdx] = ((doc as any).lastAutoTable?.finalY ?? y) + 14;
    }

    const sections: Section[] = [
      {
        title: `Priorities (${pub.priorities.length})`,
        head: ["Title", "Due", "Status"],
        rows: pub.priorities.map((p: any) => [dash(p.title), dash(p.due_date), p.done ? "✓" : "○"]),
        columnStyles: { 1: { cellWidth: 56 }, 2: { cellWidth: 28, halign: "center" } },
        empty: "No priorities.",
      },
      {
        title: `Tasks (${pub.tasks.length})`,
        head: ["Area", "Title", "Due", "S"],
        rows: pub.tasks.map((t: any) => [dash(t.area), dash(t.title), dash(t.due_date), t.done ? "✓" : "○"]),
        columnStyles: { 0: { cellWidth: 54 }, 2: { cellWidth: 46 }, 3: { cellWidth: 18, halign: "center" } },
        empty: "No tasks.",
      },
      {
        title: `Expenses (${pub.expenses.length})`,
        head: ["Name", "Amount", "Due", "S"],
        rows: pub.expenses.map((e: any) => [dash(e.name), money(e.amount), dash(e.due_date), e.paid ? "P" : "D"]),
        columnStyles: { 1: { cellWidth: 52, halign: "right" }, 2: { cellWidth: 46 }, 3: { cellWidth: 18, halign: "center" } },
        empty: "No expenses.",
      },
      {
        title: `One Off's (${pub.pawn.length})`,
        head: ["Item", "Amount", "Deadline", "Status"],
        rows: pub.pawn.map((p: any) => [dash(p.item), money(p.amount), dash(p.deadline), dash(p.status)]),
        columnStyles: { 1: { cellWidth: 52, halign: "right" }, 2: { cellWidth: 46 }, 3: { cellWidth: 40, halign: "center" } },
        empty: "No items.",
      },
      {
        title: `Grocery (${pub.grocery.length})`,
        head: ["Item", "Qty", "Category", "S"],
        rows: pub.grocery.map((g: any) => [dash(g.name), String(g.qty ?? 1), dash(g.category), g.checked ? "✓" : "○"]),
        columnStyles: { 1: { cellWidth: 26, halign: "right" }, 2: { cellWidth: 56 }, 3: { cellWidth: 18, halign: "center" } },
        empty: "Empty list.",
      },
      {
        title: `Vault Notes (${data.vaultNotes.length})`,
        head: ["Title", "Updated"],
        rows: data.vaultNotes.map((n: any) => [
          dash(n.title || "Untitled"),
          n.updated_at ? format(new Date(n.updated_at), "MMM d") : "—",
        ]),
        columnStyles: { 1: { cellWidth: 52 } },
        empty: "No notes.",
      },
    ];

    // Distribute sections: alternate columns, but pack into whichever column has more room
    sections.forEach((s) => {
      const col = colCursorY[0] <= colCursorY[1] ? 0 : 1;
      renderSection(col, s);
    });

    // ---------- Footer ----------
    const footerY = pageH - footerH;
    doc.setDrawColor(220);
    doc.setLineWidth(0.5);
    doc.line(margin, footerY + 6, pageW - margin, footerY + 6);

    const totalItems =
      pub.priorities.length + pub.tasks.length + pub.expenses.length +
      pub.pawn.length + pub.grocery.length + data.vaultNotes.length;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(0);
    doc.text("plan.It", margin, footerY + 18);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(muted[0], muted[1], muted[2]);
    doc.text(`· Exported ${fileStamp}`, margin + 28, footerY + 18);

    doc.text(
      `${sections.length} sections · ${totalItems} items`,
      pageW / 2,
      footerY + 18,
      { align: "center" }
    );

    doc.text("Single-page snapshot · Letter", pageW - margin, footerY + 18, { align: "right" });
    doc.setTextColor(0);

    // Metadata for "print-ready" PDF properties
    doc.setProperties({
      title: `plan.It Personal Report — ${fileStamp}`,
      subject: "Personal organization export",
      author: userLabel,
      creator: "plan.It",
      keywords: "plan.It, export, priorities, tasks, expenses, one off's, grocery, vault",
    });

    doc.save(`planit-report-${fileStamp}.pdf`);
    toast.success("PDF report downloaded");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Export data" className="h-10 w-10">
          <Download className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => downloadCsv().catch((e) => toast.error(e.message))}>
          <FileArchive className="h-4 w-4 mr-2" />CSV bundle (.zip)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => downloadPdf().catch((e) => toast.error(e.message))}>
          <FileText className="h-4 w-4 mr-2" />PDF report
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}