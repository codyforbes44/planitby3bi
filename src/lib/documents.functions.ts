import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const DOC_BUCKET = "documents";

export const DOC_CATEGORIES = [
  "bill", "receipt", "statement", "insurance", "tax",
  "contract", "id", "medical", "vehicle", "other",
] as const;

/**
 * Generate (or refresh) the cached structured summary for one document.
 * Called right after upload and from the Documents UI; failures are recorded on
 * the row so the UI can show a retry instead of blocking the upload.
 */
export const summarizeDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), force: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("documents")
      .select("id,title,file_name,mime_type,storage_path,summary,summary_json,summarized_at")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);

    if (!data.force && row.summarized_at && row.summary) {
      return { ok: true, cached: true, summary: row.summary, summary_json: row.summary_json };
    }

    const { isSummarizableMime, generateDocumentSummary, summaryToText, SUMMARY_MODEL } =
      await import("./document-summary.server");

    if (!isSummarizableMime(row.mime_type)) {
      await context.supabase
        .from("documents")
        .update({
          summary_error: "This file type can't be summarized automatically.",
          summarized_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      return { ok: false, unsupported: true };
    }

    try {
      const { data: blob, error: dErr } = await context.supabase.storage
        .from(DOC_BUCKET)
        .download(row.storage_path);
      if (dErr || !blob) throw new Error(dErr?.message ?? "could not download document");
      const summary = await generateDocumentSummary({
        bytes: new Uint8Array(await blob.arrayBuffer()),
        mime: row.mime_type ?? "application/octet-stream",
        fileName: row.file_name,
        title: row.title,
      });
      const text = summaryToText(summary);
      const { error: uErr } = await context.supabase
        .from("documents")
        .update({
          summary: text,
          summary_json: JSON.parse(JSON.stringify(summary)),
          summary_model: SUMMARY_MODEL,
          summary_error: null,
          summarized_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (uErr) throw new Error(uErr.message);
      return { ok: true, cached: false, summary: text, summary_json: summary };
    } catch (e: any) {
      const message = String(e?.message ?? e).slice(0, 500);
      await context.supabase
        .from("documents")
        .update({ summary_error: message, summarized_at: new Date().toISOString() })
        .eq("id", row.id);
      return { ok: false, error: message };
    }
  });
