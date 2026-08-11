import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Download, FileText, FileArchive } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { exportBundle } from "@/lib/data.functions";
import { toast } from "sonner";
import { format } from "date-fns";
import { useState } from "react";
import { ReportDialog } from "@/components/report-dialog";

export function ExportMenu() {
  const get = useServerFn(exportBundle);
  const [reportOpen, setReportOpen] = useState(false);

  async function downloadCsv() {
    const data = await get({});
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    for (const [name, content] of Object.entries(data.csv)) zip.file(name, content as string);
    const blob = await zip.generateAsync({ type: "blob" });
    triggerDownload(blob, `atelier-${format(new Date(), "yyyy-MM-dd")}.zip`);
    toast.success("CSV bundle downloaded");
  }

  return (
    <>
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
        <DropdownMenuItem onClick={() => setReportOpen(true)}>
          <FileText className="h-4 w-4 mr-2" />PDF report…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <ReportDialog open={reportOpen} onOpenChange={setReportOpen} />
    </>
  );
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}