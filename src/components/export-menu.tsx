import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Download, FileText, FileArchive } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { exportBundle } from "@/lib/data.functions";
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

    // A4 portrait, print-ready
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 48; // ~0.67"
    const contentW = pageW - margin * 2;
    const brand: [number, number, number] = [180, 84, 26];
    const muted: [number, number, number] = [110, 110, 110];
    const today = new Date();
    const generatedAt = format(today, "EEEE, MMMM d, yyyy 'at' h:mm a");
    const fileStamp = format(today, "yyyy-MM-dd");
    const userLabel = data.user?.email ?? "Personal export";

    const money = (n: unknown) =>
      `$${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
    const yesNo = (v: unknown) => (v ? "Yes" : "No");

    // Split public vs private (vault)
    const pub = {
      priorities: data.priorities.filter((p: any) => !p.is_private),
      expenses: data.expenses.filter((e: any) => !e.is_private),
      pawn: data.pawn.filter((p: any) => !p.is_private),
      tasks: data.tasks.filter((t: any) => !t.is_private),
      grocery: data.grocery.filter((g: any) => !g.is_private),
    };
    const priv = {
      priorities: data.priorities.filter((p: any) => p.is_private),
      expenses: data.expenses.filter((e: any) => e.is_private),
      pawn: data.pawn.filter((p: any) => p.is_private),
      tasks: data.tasks.filter((t: any) => t.is_private),
      grocery: data.grocery.filter((g: any) => g.is_private),
    };

    const totals = {
      expensesDue: pub.expenses.filter((e: any) => !e.paid).reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0),
      expensesPaid: pub.expenses.filter((e: any) => e.paid).reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0),
      pawnActive: pub.pawn.filter((p: any) => p.status === "active").reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0),
      tasksOpen: pub.tasks.filter((t: any) => !t.done).length,
      prioritiesOpen: pub.priorities.filter((p: any) => !p.done).length,
      groceryOpen: pub.grocery.filter((g: any) => !g.checked).length,
    };

    // ---------- Header & footer ----------
    function drawChrome(pageTitle: string) {
      // Top brand bar
      doc.setFillColor(brand[0], brand[1], brand[2]);
      doc.rect(0, 0, pageW, 4, "F");
      // Header text
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(brand[0], brand[1], brand[2]);
      doc.text("plan.It", margin, 28);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.setFontSize(9);
      doc.text(pageTitle, margin + 36, 28);
      doc.text(userLabel, pageW - margin, 28, { align: "right" });
      // Footer rule
      doc.setDrawColor(220);
      doc.setLineWidth(0.5);
      doc.line(margin, pageH - 36, pageW - margin, pageH - 36);
      // Footer text
      doc.setFontSize(8);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(`Generated ${generatedAt}`, margin, pageH - 22);
      const pageNum = (doc as any).internal.getCurrentPageInfo().pageNumber;
      doc.text(`Page ${pageNum}`, pageW - margin, pageH - 22, { align: "right" });
      doc.setTextColor(0);
    }

    // Apply chrome to every page (after content is laid down we re-stamp page numbers)
    function newPage(title: string) {
      doc.addPage();
      drawChrome(title);
    }

    // ---------- Cover ----------
    drawChrome("Personal Report");
    doc.setTextColor(0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(28);
    doc.text("Personal Report", margin, 140);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    doc.text("A complete snapshot of your plan.It workspace", margin, 162);
    doc.setTextColor(0);

    // Summary card
    const cardY = 200;
    doc.setDrawColor(230);
    doc.setFillColor(250, 248, 245);
    doc.roundedRect(margin, cardY, contentW, 220, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("At a glance", margin + 18, cardY + 26);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const stats: Array<[string, string]> = [
      ["Open priorities", String(totals.prioritiesOpen)],
      ["Open tasks", String(totals.tasksOpen)],
      ["Grocery items to buy", String(totals.groceryOpen)],
      ["Expenses outstanding", money(totals.expensesDue)],
      ["Expenses paid (tracked)", money(totals.expensesPaid)],
      ["One Off's active value", money(totals.pawnActive)],
      ["Vault notes", String(data.vaultNotes.length)],
      ["Task areas", String(data.areas.length)],
    ];
    const colW = contentW / 2 - 18;
    stats.forEach(([label, value], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = margin + 18 + col * (colW + 18);
      const y = cardY + 56 + row * 36;
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(label, x, y);
      doc.setTextColor(0);
      doc.setFont("helvetica", "bold");
      doc.text(value, x + colW, y, { align: "right" });
      doc.setFont("helvetica", "normal");
    });

    // Table of contents
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Contents", margin, cardY + 260);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const toc = [
      "1. Priorities",
      "2. Tasks (by area)",
      "3. Expenses",
      "4. One Off's items",
      "5. Grocery list",
      "6. Vault notes",
      data.vaultNotes.length || priv.priorities.length || priv.expenses.length || priv.tasks.length || priv.pawn.length || priv.grocery.length
        ? "7. Private items (vault)"
        : null,
    ].filter(Boolean) as string[];
    toc.forEach((line, i) => doc.text(line, margin, cardY + 282 + i * 16));

    // ---------- Section helper ----------
    const tableOpts = {
      margin: { left: margin, right: margin, top: 56, bottom: 50 },
      styles: { fontSize: 9, cellPadding: 5, overflow: "linebreak" as const, valign: "middle" as const },
      headStyles: { fillColor: brand, textColor: 255, fontStyle: "bold" as const },
      alternateRowStyles: { fillColor: [250, 248, 245] as [number, number, number] },
      theme: "striped" as const,
    };

    function sectionStart(title: string, subtitle?: string) {
      newPage(title);
      doc.setTextColor(0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.text(title, margin, 76);
      if (subtitle) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(muted[0], muted[1], muted[2]);
        doc.text(subtitle, margin, 94);
        doc.setTextColor(0);
      }
    }

    function subhead(text: string) {
      const y = ((doc as any).lastAutoTable?.finalY ?? 100) + 24;
      if (y > pageH - 80) {
        newPage(text);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text(text, margin, 76);
        return 86;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(0);
      doc.text(text, margin, y);
      return y + 10;
    }

    function emptyNote(text: string, startY: number) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(10);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(text, margin, startY + 14);
      doc.setTextColor(0);
      doc.setFont("helvetica", "normal");
    }

    // ---------- 1. Priorities ----------
    sectionStart("1. Priorities", `${pub.priorities.length} item${pub.priorities.length === 1 ? "" : "s"} · ${totals.prioritiesOpen} open`);
    if (pub.priorities.length === 0) {
      emptyNote("No priorities to report.", 100);
    } else {
      autoTable(doc, {
        ...tableOpts,
        startY: 110,
        head: [["#", "Title", "Note", "Due", "Recurrence", "Status"]],
        body: pub.priorities.map((p: any, i: number) => [
          i + 1,
          dash(p.title),
          dash(p.note),
          dash(p.due_date),
          dash(p.recurrence),
          p.done ? "Done" : "Open",
        ]),
        columnStyles: { 0: { cellWidth: 24 }, 5: { cellWidth: 50, halign: "center" } },
      });
    }

    // ---------- 2. Tasks by area ----------
    sectionStart("2. Tasks", `${pub.tasks.length} task${pub.tasks.length === 1 ? "" : "s"} across ${data.areas.length} area${data.areas.length === 1 ? "" : "s"}`);
    const tasksByArea = new Map<string, any[]>();
    for (const t of pub.tasks) {
      const key = t.area ?? "uncategorized";
      if (!tasksByArea.has(key)) tasksByArea.set(key, []);
      tasksByArea.get(key)!.push(t);
    }
    if (tasksByArea.size === 0) {
      emptyNote("No tasks to report.", 100);
    } else {
      let firstY = 110;
      const areaNames = Array.from(tasksByArea.keys()).sort();
      areaNames.forEach((area, idx) => {
        const rows = tasksByArea.get(area)!;
        const startY = idx === 0 ? firstY : subhead(`${area} (${rows.length})`);
        if (idx === 0) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(12);
          doc.text(`${area} (${rows.length})`, margin, startY - 4);
        }
        autoTable(doc, {
          ...tableOpts,
          startY: startY + 6,
          head: [["Title", "Project", "Due", "Recurrence", "Status"]],
          body: rows.map((t: any) => [
            dash(t.title),
            dash(t.project),
            dash(t.due_date),
            dash(t.recurrence),
            t.done ? "Done" : "Open",
          ]),
          columnStyles: { 4: { cellWidth: 50, halign: "center" } },
        });
      });
    }

    // ---------- 3. Expenses ----------
    sectionStart(
      "3. Expenses",
      `Outstanding ${money(totals.expensesDue)} · Paid ${money(totals.expensesPaid)}`,
    );
    if (pub.expenses.length === 0) {
      emptyNote("No expenses to report.", 100);
    } else {
      autoTable(doc, {
        ...tableOpts,
        startY: 110,
        head: [["Name", "Category", "Amount", "Due", "Recurrence", "Status"]],
        body: pub.expenses.map((e: any) => [
          dash(e.name),
          dash(e.category),
          money(e.amount),
          dash(e.due_date),
          dash(e.recurrence),
          e.paid ? "Paid" : "Due",
        ]),
        columnStyles: {
          2: { halign: "right", cellWidth: 70 },
          5: { cellWidth: 50, halign: "center" },
        },
        foot: [["Total", "", money(pub.expenses.reduce((a: number, b: any) => a + Number(b.amount ?? 0), 0)), "", "", ""]],
        footStyles: { fillColor: [240, 235, 228], textColor: 0, fontStyle: "bold" },
      });
    }

    // ---------- 4. One Off's ----------
    sectionStart("4. One Off's items", `Active value ${money(totals.pawnActive)}`);
    if (pub.pawn.length === 0) {
      emptyNote("No one off items to report.", 100);
    } else {
      autoTable(doc, {
        ...tableOpts,
        startY: 110,
        head: [["Item", "Amount", "Deadline", "Status"]],
        body: pub.pawn.map((p: any) => [
          dash(p.item),
          money(p.amount),
          dash(p.deadline),
          dash(p.status),
        ]),
        columnStyles: {
          1: { halign: "right", cellWidth: 80 },
          3: { cellWidth: 80, halign: "center" },
        },
      });
    }

    // ---------- 5. Grocery ----------
    sectionStart("5. Grocery list", `${totals.groceryOpen} to buy · ${pub.grocery.length - totals.groceryOpen} checked off`);
    if (pub.grocery.length === 0) {
      emptyNote("Grocery list is empty.", 100);
    } else {
      const byCat = new Map<string, any[]>();
      for (const g of pub.grocery) {
        const k = g.category ?? "Other";
        if (!byCat.has(k)) byCat.set(k, []);
        byCat.get(k)!.push(g);
      }
      let first = true;
      Array.from(byCat.keys()).sort().forEach((cat) => {
        const rows = byCat.get(cat)!;
        const y = first ? 110 : subhead(`${cat} (${rows.length})`) + 6;
        if (first) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(12);
          doc.text(`${cat} (${rows.length})`, margin, y - 4);
        }
        first = false;
        autoTable(doc, {
          ...tableOpts,
          startY: y,
          head: [["Item", "Qty", "Unit", "Aisle", "Est. price", "Status"]],
          body: rows.map((g: any) => [
            dash(g.name),
            String(g.qty ?? 1),
            dash(g.unit),
            dash(g.aisle),
            g.est_price != null ? money(g.est_price) : "—",
            g.checked ? "✓" : "☐",
          ]),
          columnStyles: {
            1: { cellWidth: 40, halign: "right" },
            4: { halign: "right", cellWidth: 70 },
            5: { cellWidth: 40, halign: "center" },
          },
        });
      });
    }

    // ---------- 6. Vault notes ----------
    sectionStart("6. Vault notes", `${data.vaultNotes.length} note${data.vaultNotes.length === 1 ? "" : "s"}`);
    if (data.vaultNotes.length === 0) {
      emptyNote("No notes saved.", 100);
    } else {
      let y = 110;
      data.vaultNotes.forEach((n: any, i: number) => {
        const title = dash(n.title || `Untitled note ${i + 1}`);
        const body = String(n.body ?? "");
        const wrapped = doc.splitTextToSize(body, contentW);
        const blockH = 28 + wrapped.length * 12;
        if (y + blockH > pageH - 60) {
          newPage("6. Vault notes (cont.)");
          y = 76;
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(0);
        doc.text(title, margin, y);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(muted[0], muted[1], muted[2]);
        doc.text(
          `Updated ${n.updated_at ? format(new Date(n.updated_at), "MMM d, yyyy") : "—"}`,
          margin,
          y + 12,
        );
        doc.setFontSize(10);
        doc.setTextColor(0);
        doc.text(wrapped, margin, y + 26);
        y += blockH + 8;
      });
    }

    // ---------- 7. Private items (vault) ----------
    const hasPriv =
      priv.priorities.length || priv.expenses.length || priv.pawn.length || priv.tasks.length || priv.grocery.length;
    if (hasPriv) {
      sectionStart("7. Private items (vault)", "Marked private and excluded from shared family views.");
      const privSection = (label: string, head: string[], rows: any[][]) => {
        if (rows.length === 0) return;
        const y = subhead(label);
        autoTable(doc, { ...tableOpts, startY: y + 6, head: [head], body: rows });
      };
      privSection(
        `Priorities (${priv.priorities.length})`,
        ["Title", "Due", "Status"],
        priv.priorities.map((p: any) => [dash(p.title), dash(p.due_date), p.done ? "Done" : "Open"]),
      );
      privSection(
        `Tasks (${priv.tasks.length})`,
        ["Area", "Title", "Due", "Status"],
        priv.tasks.map((t: any) => [dash(t.area), dash(t.title), dash(t.due_date), t.done ? "Done" : "Open"]),
      );
      privSection(
        `Expenses (${priv.expenses.length})`,
        ["Name", "Amount", "Due", "Status"],
        priv.expenses.map((e: any) => [dash(e.name), money(e.amount), dash(e.due_date), e.paid ? "Paid" : "Due"]),
      );
      privSection(
        `One Off's (${priv.pawn.length})`,
        ["Item", "Amount", "Deadline", "Status"],
        priv.pawn.map((p: any) => [dash(p.item), money(p.amount), dash(p.deadline), dash(p.status)]),
      );
      privSection(
        `Grocery (${priv.grocery.length})`,
        ["Item", "Qty", "Category", "Status"],
        priv.grocery.map((g: any) => [dash(g.name), String(g.qty ?? 1), dash(g.category), g.checked ? "✓" : "☐"]),
      );
    }

    // ---------- Re-stamp chrome on every page (autoTable adds pages without chrome) ----------
    const total = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      // Footer "Page X of Y" overlay (covers existing footer text area)
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, pageH - 32, contentW, 16, "F");
      doc.setFontSize(8);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(`Generated ${generatedAt}`, margin, pageH - 22);
      doc.text(`Page ${i} of ${total}`, pageW - margin, pageH - 22, { align: "right" });
      doc.setTextColor(0);
    }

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