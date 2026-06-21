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
    const doc = new jsPDF();
    const today = format(new Date(), "EEEE, MMMM d, yyyy");
    doc.setFontSize(20); doc.text("plan.It — Personal Organization", 14, 18);
    doc.setFontSize(10); doc.setTextColor(120); doc.text(today, 14, 26);
    doc.setTextColor(0);

    const section = (title: string, head: string[], rows: any[][]) => {
      const y = (doc as any).lastAutoTable?.finalY ?? 30;
      doc.setFontSize(14); doc.text(title, 14, y + 12);
      autoTable(doc, {
        startY: y + 16,
        head: [head],
        body: rows,
        styles: { fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [180, 84, 26] },
      });
    };

    section("Priorities", ["#", "Title", "Due", "Done"], data.priorities.map((p, i) => [
      i + 1, p.title, p.due_date ?? "—", p.done ? "yes" : ""
    ]));
    section("Expenses", ["Name", "Amount", "Category", "Due", "Paid"], data.expenses.map((e) => [
      e.name, `$${Number(e.amount).toFixed(0)}`, e.category ?? "—", e.due_date ?? "—", e.paid ? "yes" : ""
    ]));
    section("Pawn", ["Item", "Amount", "Deadline", "Status"], data.pawn.map((p) => [
      p.item, `$${Number(p.amount).toFixed(0)}`, p.deadline ?? "—", p.status
    ]));
    section("Tasks", ["Area", "Title", "Due", "Done"], data.tasks.map((t) => [
      t.area, t.title, t.due_date ?? "—", t.done ? "yes" : ""
    ]));

    doc.save(`atelier-${format(new Date(), "yyyy-MM-dd")}.pdf`);
    toast.success("PDF downloaded");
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