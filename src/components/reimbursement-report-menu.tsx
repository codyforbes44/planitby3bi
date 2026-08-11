import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FileSpreadsheet, FileText, Receipt } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { getReimbursementReport } from "@/lib/data.functions";
import { toast } from "sonner";
import { format } from "date-fns";

type Row = {
  name: string; amount: number; category: string; source: string;
  due_date: string | null; paid: boolean; stage: string;
  submitted_at: string | null; reimbursed_at: string | null;
  payment_account_name: string | null; payment_account_last4: string | null;
};

const STAGES = ["pending", "submitted", "reimbursed"] as const;
const STAGE_LABEL: Record<string, string> = {
  pending: "Pending", submitted: "Submitted", reimbursed: "Reimbursed",
};

function money(n: number) {
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function groupTotals(rows: Row[], key: "category" | "source") {
  const map = new Map<string, { pending: number; submitted: number; reimbursed: number; count: number; total: number }>();
  for (const r of rows) {
    const k = r[key] || "Unassigned";
    const cur = map.get(k) ?? { pending: 0, submitted: 0, reimbursed: 0, count: 0, total: 0 };
    cur[r.stage as (typeof STAGES)[number]] += r.amount;
    cur.count += 1;
    cur.total += r.amount;
    map.set(k, cur);
  }
  return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
}

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReimbursementReportMenu() {
  const get = useServerFn(getReimbursementReport);
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = (await get({} as never)) as { rows: Row[]; email: string | null };
    if (!data.rows.length) {
      toast.info("No reimbursable expenses to report yet");
      return null;
    }
    return data;
  }

  async function exportCsv() {
    setBusy(true);
    try {
      const data = await load();
      if (!data) return;
      const stamp = format(new Date(), "yyyy-MM-dd");
      const lines: string[] = [];
      lines.push("Reimbursement report," + stamp);
      lines.push("");
      lines.push("Summary by category");
      lines.push(["Category", "Items", "Pending", "Submitted", "Reimbursed", "Total"].join(","));
      for (const [k, v] of groupTotals(data.rows, "category")) {
        lines.push([k, v.count, v.pending.toFixed(2), v.submitted.toFixed(2), v.reimbursed.toFixed(2), v.total.toFixed(2)].map(csvCell).join(","));
      }
      lines.push("");
      lines.push("Summary by reimbursement source");
      lines.push(["Reimburse from", "Items", "Pending", "Submitted", "Reimbursed", "Total"].join(","));
      for (const [k, v] of groupTotals(data.rows, "source")) {
        lines.push([k, v.count, v.pending.toFixed(2), v.submitted.toFixed(2), v.reimbursed.toFixed(2), v.total.toFixed(2)].map(csvCell).join(","));
      }
      lines.push("");
      lines.push("Line items");
      lines.push(["Expense", "Amount", "Category", "Reimburse from", "Status", "Due date", "Submitted", "Reimbursed", "Payment account"].join(","));
      for (const r of data.rows) {
        lines.push([
          r.name, r.amount.toFixed(2), r.category, r.source, STAGE_LABEL[r.stage],
          r.due_date ?? "", r.submitted_at ? format(new Date(r.submitted_at), "yyyy-MM-dd") : "",
          r.reimbursed_at ? format(new Date(r.reimbursed_at), "yyyy-MM-dd") : "",
          [r.payment_account_name, r.payment_account_last4 ? `••${r.payment_account_last4}` : null].filter(Boolean).join(" "),
        ].map(csvCell).join(","));
      }
      download(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }), `reimbursements-${stamp}.csv`);
      toast.success("Reimbursement CSV downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf() {
    setBusy(true);
    try {
      const data = await load();
      if (!data) return;
      const { default: jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;

      const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
      const pageW = doc.internal.pageSize.getWidth();
      const margin = 40;
      const brand: [number, number, number] = [180, 84, 26];
      const now = new Date();
      const stamp = format(now, "yyyy-MM-dd");

      doc.setFillColor(...brand);
      doc.rect(0, 0, pageW, 54, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text("Reimbursement Report", margin, 26);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(
        `${data.email ?? "Personal export"} · generated ${format(now, "MMM d, yyyy 'at' h:mm a")}`,
        margin, 42,
      );
      doc.setTextColor(20, 20, 20);

      const totals = STAGES.map((s) => ({
        stage: s,
        amount: data.rows.filter((r) => r.stage === s).reduce((a, b) => a + b.amount, 0),
        count: data.rows.filter((r) => r.stage === s).length,
      }));

      let y = 78;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text("Overview", margin, y);
      y += 6;
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Status", "Items", "Amount"]],
        body: totals.map((t) => [STAGE_LABEL[t.stage], String(t.count), money(t.amount)]),
        foot: [["Total", String(data.rows.length), money(data.rows.reduce((a, b) => a + b.amount, 0))]],
        styles: { fontSize: 9, cellPadding: 5 },
        headStyles: { fillColor: brand, textColor: 255 },
        footStyles: { fillColor: [245, 240, 236], textColor: 20, fontStyle: "bold" },
        theme: "grid",
      });

      const section = (title: string, key: "category" | "source", head: string) => {
        const startY = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY ?? y) + 22;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10.5);
        doc.text(title, margin, startY);
        autoTable(doc, {
          startY: startY + 6,
          margin: { left: margin, right: margin },
          head: [[head, "Items", "Pending", "Submitted", "Reimbursed", "Total"]],
          body: groupTotals(data.rows, key).map(([k, v]) => [
            k, String(v.count), money(v.pending), money(v.submitted), money(v.reimbursed), money(v.total),
          ]),
          styles: { fontSize: 9, cellPadding: 5 },
          headStyles: { fillColor: brand, textColor: 255 },
          columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
          theme: "grid",
        });
      };
      section("By category", "category", "Category");
      section("By reimbursement source", "source", "Reimburse from");

      const itemsY = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY ?? y) + 22;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text("Line items", margin, itemsY);
      autoTable(doc, {
        startY: itemsY + 6,
        margin: { left: margin, right: margin },
        head: [["Expense", "Category", "Reimburse from", "Status", "Due", "Amount"]],
        body: data.rows.map((r) => [
          r.name, r.category, r.source, STAGE_LABEL[r.stage],
          r.due_date ? format(new Date(`${r.due_date}T00:00:00`), "MMM d") : "—",
          money(r.amount),
        ]),
        styles: { fontSize: 8.5, cellPadding: 4.5 },
        headStyles: { fillColor: brand, textColor: 255 },
        columnStyles: { 5: { halign: "right" } },
        theme: "striped",
        didDrawPage: () => {
          const h = doc.internal.pageSize.getHeight();
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(120, 120, 120);
          doc.text(
            `Reimbursement report · ${format(now, "MMM d, yyyy")} · ${data.rows.length} items`,
            margin, h - 20,
          );
          doc.setTextColor(20, 20, 20);
        },
      });

      doc.save(`reimbursements-${stamp}.pdf`);
      toast.success("Reimbursement PDF downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-2" disabled={busy}>
          <Receipt className="h-4 w-4" />
          {busy ? "Preparing…" : "Reimbursement report"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={exportCsv}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />Download CSV
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportPdf}>
          <FileText className="mr-2 h-4 w-4" />Download PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
