import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Download, Eye, ExternalLink, Loader2, ShieldAlert } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { exportBundle } from "@/lib/data.functions";
import {
  DEFAULT_REPORT_OPTIONS,
  REPORT_SECTIONS,
  buildPersonalReport,
  type ReportBundle,
  type ReportOptions,
  type ReportSectionKey,
} from "@/lib/personal-report";
import { toast } from "sonner";

const STORE_KEY = "planit.report.options.v1";

function loadOptions(): ReportOptions {
  if (typeof window === "undefined") return DEFAULT_REPORT_OPTIONS;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT_REPORT_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<ReportOptions>;
    return {
      ...DEFAULT_REPORT_OPTIONS,
      ...parsed,
      sections: { ...DEFAULT_REPORT_OPTIONS.sections, ...(parsed.sections ?? {}) },
    };
  } catch {
    return DEFAULT_REPORT_OPTIONS;
  }
}

export function ReportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const get = useServerFn(exportBundle);
  const [opts, setOpts] = useState<ReportOptions>(DEFAULT_REPORT_OPTIONS);
  const [busy, setBusy] = useState<"preview" | "download" | null>(null);
  const [preview, setPreview] = useState<{ url: string; pages: number; fileName: string } | null>(null);
  const bundle = useRef<ReportBundle | null>(null);

  useEffect(() => {
    if (open) setOpts(loadOptions());
  }, [open]);

  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(STORE_KEY, JSON.stringify(opts));
  }, [opts]);

  // Options changed → the on-screen preview is stale.
  useEffect(() => {
    setPreview((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return null;
    });
  }, [opts]);

  useEffect(() => {
    if (!open) {
      setPreview((p) => {
        if (p) URL.revokeObjectURL(p.url);
        return null;
      });
    }
  }, [open]);

  const anySection = Object.values(opts.sections).some(Boolean) || opts.includeSummary || opts.includeCharts;

  const build = useCallback(async () => {
    if (!bundle.current) bundle.current = (await get({})) as unknown as ReportBundle;
    const { default: jsPDF } = await import("jspdf");
    const autoTable = (await import("jspdf-autotable")).default;
    const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait", compress: true });
    const meta = buildPersonalReport(doc, autoTable, bundle.current, opts);
    return { doc, ...meta };
  }, [get, opts]);

  async function runPreview() {
    setBusy("preview");
    try {
      const { doc, fileName, pages } = await build();
      const url = URL.createObjectURL(doc.output("blob"));
      setPreview({ url, pages, fileName });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not build the preview");
    } finally {
      setBusy(null);
    }
  }

  async function runDownload() {
    setBusy("download");
    try {
      const { doc, fileName } = await build();
      doc.save(fileName);
      toast.success("PDF report downloaded");
    } catch (e: any) {
      toast.error(e?.message ?? "Could not build the report");
    } finally {
      setBusy(null);
    }
  }

  const toggleSection = (key: ReportSectionKey) =>
    setOpts((o) => ({ ...o, sections: { ...o.sections, [key]: !o.sections[key] } }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92dvh] overflow-hidden p-0 gap-0">
        <DialogHeader className="px-5 pt-5 pb-4">
          <DialogTitle>Personal report</DialogTitle>
          <DialogDescription>
            Choose what to include, preview it here, then download.
          </DialogDescription>
        </DialogHeader>
        <Separator />
        <div className="grid md:grid-cols-[300px_1fr] max-h-[calc(92dvh-9rem)]">
          <ScrollArea className="max-h-[46dvh] md:max-h-none border-b md:border-b-0 md:border-r">
            <div className="p-5 space-y-5">
              <div className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Overview</p>
                <Row
                  id="opt-summary"
                  label="Cover summary"
                  hint="KPI cards and financial tables"
                  checked={opts.includeSummary}
                  onChange={() => setOpts((o) => ({ ...o, includeSummary: !o.includeSummary }))}
                />
                <Row
                  id="opt-charts"
                  label="Summary charts"
                  hint="Reimbursement pipeline, categories, progress"
                  checked={opts.includeCharts}
                  onChange={() => setOpts((o) => ({ ...o, includeCharts: !o.includeCharts }))}
                />
              </div>
              <Separator />
              <div className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Sections</p>
                {REPORT_SECTIONS.map((s) => (
                  <Row
                    key={s.key}
                    id={`opt-${s.key}`}
                    label={s.label}
                    hint={s.hint}
                    checked={opts.sections[s.key]}
                    onChange={() => toggleSection(s.key)}
                  />
                ))}
              </div>
              <Separator />
              <div className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Privacy</p>
                <Row
                  id="opt-vault-body"
                  label="Vault note contents"
                  hint="Off by default — titles only"
                  checked={opts.includeVaultContents}
                  disabled={!opts.sections.vault}
                  onChange={() => setOpts((o) => ({ ...o, includeVaultContents: !o.includeVaultContents }))}
                />
                {opts.includeVaultContents && opts.sections.vault ? (
                  <p className="flex gap-2 rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    Private note bodies will be printed in plain text in this file.
                  </p>
                ) : null}
              </div>
            </div>
          </ScrollArea>

          <div className="flex flex-col min-h-[40dvh]">
            <div className="flex-1 bg-muted/40 p-3 overflow-hidden">
              {preview ? (
                <iframe
                  title="Personal report preview"
                  src={`${preview.url}#toolbar=0&view=FitH`}
                  className="h-full w-full min-h-[46dvh] rounded-md border bg-background"
                />
              ) : (
                <div className="flex h-full min-h-[46dvh] flex-col items-center justify-center gap-3 rounded-md border border-dashed text-center px-6">
                  <Eye className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Generate a preview to see the report before downloading.
                  </p>
                  <Button onClick={runPreview} disabled={busy !== null || !anySection}>
                    {busy === "preview" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Eye className="h-4 w-4 mr-2" />}
                    Generate preview
                  </Button>
                </div>
              )}
            </div>
            <Separator />
            <div className="flex flex-wrap items-center justify-between gap-2 p-4">
              <p className="text-xs text-muted-foreground">
                {preview ? `${preview.pages} page${preview.pages === 1 ? "" : "s"} · ${preview.fileName}` : "Preview not generated yet"}
              </p>
              <div className="flex flex-wrap gap-2">
                {preview ? (
                  <Button variant="outline" size="sm" asChild>
                    <a href={preview.url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4 mr-2" />Open in tab
                    </a>
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" onClick={runPreview} disabled={busy !== null || !anySection}>
                  {busy === "preview" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Eye className="h-4 w-4 mr-2" />}
                  {preview ? "Refresh preview" : "Preview"}
                </Button>
                <Button size="sm" onClick={runDownload} disabled={busy !== null || !anySection}>
                  {busy === "download" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                  Download PDF
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Row({
  id,
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm">{label}</Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}
