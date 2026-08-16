import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  DOC_BUCKET, DOC_CATEGORIES, createDocument, deleteDocument,
  getDocumentLink, listDocuments, updateDocument, summarizeDocument,
  listDocumentBuckets,
} from "@/lib/documents.functions";
import { listAreas } from "@/lib/data.functions";
import { appCategoryOptions } from "@/lib/app-categories";
import { DocumentCategoriesDialog } from "@/components/document-categories-dialog";
import { appMeta } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { DocumentReminders } from "@/components/document-reminders";
import { SummaryVersionsDialog } from "@/components/summary-versions-dialog";
import { rankDocuments, formatDocDate } from "@/lib/document-match";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  FileText, Loader2, Trash2, Upload, ExternalLink, Lock, Sparkles, RefreshCw,
  Search, ChevronDown, X,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => appMeta("Documents"),
  component: DocumentsPage,
});

const CATEGORY_LABELS: Record<string, string> = {
  bill: "Bill", receipt: "Receipt", statement: "Statement", insurance: "Insurance",
  tax: "Tax", contract: "Contract", id: "ID", medical: "Medical",
  vehicle: "Vehicle", other: "Other",
};

function formatSize(bytes: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function localTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function DocumentsPage() {
  const qc = useQueryClient();
  const list = useServerFn(listDocuments);
  const create = useServerFn(createDocument);
  const update = useServerFn(updateDocument);
  const del = useServerFn(deleteDocument);
  const link = useServerFn(getDocumentLink);
  const summarize = useServerFn(summarizeDocument);
  const listBuckets = useServerFn(listDocumentBuckets);
  const listAreasFn = useServerFn(listAreas);

  const docsQ = useQuery({ queryKey: ["documents"], queryFn: () => list({}) });
  const bucketsQ = useQuery({ queryKey: ["document-buckets"], queryFn: () => listBuckets({}) });
  const areasQ = useQuery({ queryKey: ["areas"], queryFn: () => listAreasFn({}) });
  const buckets = bucketsQ.data ?? [];
  const appCategories = appCategoryOptions(areasQ.data ?? []);
  const bucketName = (id: string | null | undefined) =>
    id ? buckets.find((b) => b.id === id)?.name ?? null : null;
  const appCategoryName = (slug: string | null | undefined) =>
    slug ? appCategories.find((o) => o.slug === slug)?.name ?? slug : null;

  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("bill");
  const [bucketId, setBucketId] = useState<string>("none");
  const [areaSlug, setAreaSlug] = useState<string>("none");
  const [docDate, setDocDate] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showUpload, setShowUpload] = useState(false);

  const reset = () => {
    setFile(null); setTitle(""); setDescription(""); setDocDate(""); setIsPrivate(false);
    setBucketId("none"); setAreaSlug("none");
    if (fileRef.current) fileRef.current.value = "";
  };

  const upload = async () => {
    if (!file) return toast.error("Choose a file first");
    if (file.size > 25 * 1024 * 1024) return toast.error("Files must be under 25 MB");
    setUploading(true);
    try {
      const { data: session } = await supabase.auth.getUser();
      const uid = session.user?.id;
      if (!uid) throw new Error("Not signed in");
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${uid}/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from(DOC_BUCKET).upload(path, file, {
        cacheControl: "3600", upsert: false, contentType: file.type || undefined,
      });
      if (error) throw new Error(error.message);
      const created = await create({
        data: {
          title: (title.trim() || file.name).slice(0, 200),
          description: description.trim() || undefined,
          category: category as (typeof DOC_CATEGORIES)[number],
          storage_path: path,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type || undefined,
          doc_date: docDate || undefined,
          bucket_id: bucketId === "none" ? null : bucketId,
          area_slug: areaSlug === "none" ? null : areaSlug,
          is_private: isPrivate,
        },
      });
      toast.success("Document uploaded");
      reset();
      qc.invalidateQueries({ queryKey: ["documents"] });
      if (created?.id) {
        toast.info("Reading the document…", { id: `sum-${created.id}` });
        summarize({ data: { id: created.id, force: false, timezone: localTimezone() } })
          .then((r) => {
            toast[r.ok ? "success" : "message"](
              r.ok ? "Summary ready" : "Summary unavailable for this file type",
              { id: `sum-${created.id}` },
            );
            qc.invalidateQueries({ queryKey: ["documents"] });
            qc.invalidateQueries({ queryKey: ["document-actionables", created.id] });
          })
          .catch(() => toast.error("Could not summarize document", { id: `sum-${created.id}` }));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const open = useMutation({
    mutationFn: (id: string) => link({ data: { id } }),
    onSuccess: (r) => window.open(r.url, "_blank", "noopener,noreferrer"),
    onError: () => toast.error("Could not open document"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id, purge: true } }),
    onSuccess: () => {
      toast.success("Document deleted");
      qc.invalidateQueries({ queryKey: ["documents"] });
    },
  });

  const resummarize = useMutation({
    mutationFn: (id: string) => summarize({ data: { id, force: true, timezone: localTimezone() } }),
    onSuccess: (r, id) => {
      toast[r.ok ? "success" : "message"](
        r.ok
          ? `Summary refreshed — saved as v${(r as any).version} (older versions kept)`
          : (r as any).error ?? "Could not summarize",
      );
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["summary-versions", id] });
      qc.invalidateQueries({ queryKey: ["document-actionables", id] });
    },
    onError: () => toast.error("Could not summarize document"),
  });

  const togglePrivate = useMutation({
    mutationFn: (v: { id: string; is_private: boolean }) => update({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["documents"] }),
  });

  // Re-file a document into a different document category / app category.
  const refile = useMutation({
    mutationFn: (v: { id: string; bucket_id?: string | null; area_slug?: string | null }) =>
      update({ data: v }),
    onSuccess: () => {
      toast.success("Document re-filed");
      qc.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: () => toast.error("Could not update this document"),
  });

  const inCategory = (docsQ.data ?? []).filter(
    (d) =>
      filter === "all" ||
      (filter.startsWith("bucket:")
        ? d.bucket_id === filter.slice(7)
        : filter === "unfiled"
          ? !d.bucket_id
          : d.category === filter),
  );
  // Search ranks by title > file name > notes/summary so the likeliest document
  // is always the first card — the same ranking the voice agent uses.
  const term = search.trim();
  const docs = term ? rankDocuments(inCategory as any[], term, 25) : inCategory;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-5 sm:px-6 sm:pt-8 md:pb-10">
      <header className="mb-5">
        <div className="text-[10px] uppercase tracking-[0.25em] text-primary">Files</div>
        <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Documents</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload bills, receipts, and statements. Files are private to your account and referenced across the app.
        </p>
      </header>

      <Collapsible open={showUpload} onOpenChange={setShowUpload}>
        <CollapsibleTrigger asChild>
          <Button
            variant={showUpload ? "secondary" : "default"}
            className="mb-3 h-11 w-full justify-between sm:w-auto sm:justify-start"
          >
            <span className="flex items-center gap-2">
              <Upload className="h-4 w-4" /> Upload a document
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform sm:ml-2 ${showUpload ? "rotate-180" : ""}`}
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
      <Card className="mb-6 space-y-3 p-4 paper">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="doc-file">File</Label>
            <Input
              id="doc-file" ref={fileRef} type="file"
              accept=".pdf,.png,.jpg,.jpeg,.heic,.webp,.txt,.csv,.doc,.docx,.xls,.xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-title">Title</Label>
            <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Electric bill – August" />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DOC_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-date">Document date</Label>
            <Input id="doc-date" type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Document category</Label>
            <Select value={bucketId} onValueChange={setBucketId}>
              <SelectTrigger><SelectValue placeholder="Unfiled" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unfiled</SelectItem>
                {buckets.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>App category</Label>
            <Select value={areaSlug} onValueChange={setAreaSlug}>
              <SelectTrigger><SelectValue placeholder="Not linked" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not linked</SelectItem>
                {appCategories.map((o) => (
                  <SelectItem key={o.slug} value={o.slug}>{o.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2 pb-1">
            <Switch id="doc-private" checked={isPrivate} onCheckedChange={setIsPrivate} />
            <Label htmlFor="doc-private" className="text-sm text-muted-foreground">Mark private</Label>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="doc-desc">Notes</Label>
            <Textarea id="doc-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional details, amount due, account…" />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={upload} disabled={uploading || !file} className="h-11 w-full sm:w-auto">
            {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            Upload document
          </Button>
        </div>
      </Card>
        </CollapsibleContent>
      </Collapsible>

      <div className="mb-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg">Library</h2>
          <span className="text-xs text-muted-foreground">
            {docs.length} {docs.length === 1 ? "file" : "files"}
          </span>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, notes, or summary…"
              aria-label="Search documents"
              className="h-11 pl-9 pr-9"
            />
            {term && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="h-11 sm:w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {buckets.length > 0 && (
                <>
                  {buckets.map((b) => (
                    <SelectItem key={b.id} value={`bucket:${b.id}`}>{b.name}</SelectItem>
                  ))}
                  <SelectItem value="unfiled">Unfiled</SelectItem>
                </>
              )}
              {DOC_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DocumentCategoriesDialog />
        </div>
        {term && docs.length > 1 && (
          <p className="text-xs text-muted-foreground">
            Best match first — {docs.length} documents match “{term}”.
          </p>
        )}
      </div>

      {docsQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : docs.length === 0 ? (
        <p className="text-sm italic text-muted-foreground">
          {term ? `No documents match “${term}”.` : "No documents yet."}
        </p>
      ) : (
        <ul className="space-y-2">
          {docs.map((d, i) => (
            <li key={d.id}>
              <Card className="p-4 paper">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border/60 bg-muted/40">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {term && i === 0 && docs.length > 1 && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-primary">
                        Best match
                      </span>
                    )}
                    <span className="min-w-0 break-words font-medium">{d.title}</span>
                    <span className="rounded-full border border-border/60 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                      {CATEGORY_LABELS[d.category] ?? d.category}
                    </span>
                    {bucketName(d.bucket_id) && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                        {bucketName(d.bucket_id)}
                      </span>
                    )}
                    {appCategoryName(d.area_slug) && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-primary">
                        {appCategoryName(d.area_slug)}
                      </span>
                    )}
                    {d.is_private && <Lock className="h-3.5 w-3.5 text-primary" aria-label="Private" />}
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <Select
                      value={d.bucket_id ?? "none"}
                      onValueChange={(v) =>
                        refile.mutate({ id: d.id, bucket_id: v === "none" ? null : v })
                      }
                    >
                      <SelectTrigger className="h-10" aria-label={`Document category for ${d.title}`}>
                        <SelectValue placeholder="Unfiled" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unfiled</SelectItem>
                        {buckets.map((b) => (
                          <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={d.area_slug ?? "none"}
                      onValueChange={(v) =>
                        refile.mutate({ id: d.id, area_slug: v === "none" ? null : v })
                      }
                    >
                      <SelectTrigger className="h-10" aria-label={`App category for ${d.title}`}>
                        <SelectValue placeholder="Not linked" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not linked</SelectItem>
                        {appCategories.map((o) => (
                          <SelectItem key={o.slug} value={o.slug}>{o.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {d.summary ? (
                    <div className="mt-2 rounded-md border border-border/50 bg-muted/30 p-2.5">
                      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-primary">
                        <Sparkles className="h-3 w-3" /> Summary
                        {(d.summary_version ?? 0) > 0 && (
                          <span className="text-muted-foreground">v{d.summary_version}</span>
                        )}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{d.summary}</p>
                    </div>
                  ) : d.summary_error ? (
                    <p className="mt-2 text-xs italic text-muted-foreground">
                      No summary yet — {d.summary_error}
                    </p>
                  ) : null}
                  {d.description && (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{d.description}</p>
                  )}
                  {d.summary && <DocumentReminders documentId={d.id} />}
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    {d.file_name}
                    {d.file_size ? ` · ${formatSize(Number(d.file_size))}` : ""}
                    {formatDocDate(d as any) ? ` · ${d.doc_date ? "dated" : "added"} ${formatDocDate(d as any)}` : ""}
                  </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-end gap-1 border-t border-border/40 pt-2 sm:mt-2 sm:border-0 sm:pt-0">
                  {(d.summary_version ?? 0) > 0 && (
                    <SummaryVersionsDialog
                      documentId={d.id}
                      title={d.title}
                      currentVersion={d.summary_version ?? 1}
                    />
                  )}
                  <Button
                    variant="ghost" size="sm" className="h-10 w-10 p-0" aria-label="Regenerate summary"
                    disabled={resummarize.isPending && resummarize.variables === d.id}
                    onClick={() => resummarize.mutate(d.id)}
                  >
                    {resummarize.isPending && resummarize.variables === d.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                  <Button variant="ghost" size="sm" className="h-10 w-10 p-0" onClick={() => open.mutate(d.id)} aria-label="Open document">
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost" size="sm" className="h-10 w-10 p-0" aria-label="Toggle private"
                    onClick={() => togglePrivate.mutate({ id: d.id, is_private: !d.is_private })}
                  >
                    <Lock className={d.is_private ? "h-4 w-4 text-primary" : "h-4 w-4 text-muted-foreground"} />
                  </Button>
                  <Button
                    variant="ghost" size="sm" aria-label="Delete document"
                    className="h-10 w-10 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() => remove.mutate(d.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
