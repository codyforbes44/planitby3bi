import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const DOC_BUCKET = "documents";

export const DOC_CATEGORIES = [
  "bill", "receipt", "statement", "insurance", "tax",
  "contract", "id", "medical", "vehicle", "other",
] as const;

export const ACTIONABLE_KINDS = [
  "due_date", "notice_date", "required_document", "appointment", "action",
] as const;

/**
 * Generate (or refresh) the cached structured summary for one document.
 *
 * Called right after upload and from the Documents UI. Every successful run is
 * archived as a new row in `document_summary_versions` (version 1, 2, 3 …) so an
 * older digest can be compared against a fresh one, and reminder-worthy items
 * (due dates, notice windows, required documents) are extracted into
 * `document_actionables` as pending suggestions awaiting confirmation.
 * Failures are recorded on the row so the UI can show a retry instead of
 * blocking the upload.
 */
export const summarizeDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        force: z.boolean().default(false),
        timezone: z.string().max(64).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("documents")
      .select(
        "id,title,file_name,mime_type,storage_path,summary,summary_json,summarized_at,summary_version",
      )
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);

    if (!data.force && row.summarized_at && row.summary) {
      return {
        ok: true,
        cached: true,
        version: row.summary_version ?? 1,
        summary: row.summary,
        summary_json: row.summary_json,
      };
    }

    const {
      isSummarizableMime, generateDocumentSummary, summaryToText, SUMMARY_MODEL,
      extractActionables, actionableFingerprint,
    } = await import("./document-summary.server");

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
      const version = (row.summary_version ?? 0) + 1;
      const { error: uErr } = await context.supabase
        .from("documents")
        .update({
          summary: text,
          summary_json: JSON.parse(JSON.stringify(summary)),
          summary_model: SUMMARY_MODEL,
          summary_error: null,
          summary_version: version,
          summarized_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (uErr) throw new Error(uErr.message);

      // Archive this digest as its own version so older ones stay comparable.
      await context.supabase.from("document_summary_versions").insert({
        user_id: context.userId,
        document_id: row.id,
        version,
        summary: text,
        summary_json: JSON.parse(JSON.stringify(summary)),
        summary_model: SUMMARY_MODEL,
      });

      // Extract reminders. Non-fatal: a summary is still useful without them.
      let actionables = 0;
      try {
        const items = await extractActionables({
          title: row.title,
          summary,
          today: new Date().toISOString().slice(0, 10),
          timezone: data.timezone ?? null,
        });
        if (items.length) {
          const { error: aErr } = await context.supabase.from("document_actionables").upsert(
            items.map((a) => ({
              user_id: context.userId,
              document_id: row.id,
              summary_version: version,
              kind: a.kind,
              title: a.title,
              detail: a.detail ?? null,
              due_date: a.due_date ?? null,
              due_time: a.due_time ?? null,
              all_day: !a.due_time,
              lead_days: a.lead_days ?? 0,
              fingerprint: actionableFingerprint(a),
            })),
            { onConflict: "document_id,fingerprint", ignoreDuplicates: true },
          );
          if (!aErr) actionables = items.length;
        }
      } catch (e) {
        console.error("actionable extraction failed (non-fatal)", e);
      }

      return { ok: true, cached: false, version, actionables, summary: text, summary_json: summary };
    } catch (e: any) {
      const message = String(e?.message ?? e).slice(0, 500);
      await context.supabase
        .from("documents")
        .update({ summary_error: message, summarized_at: new Date().toISOString() })
        .eq("id", row.id);
      return { ok: false, error: message };
    }
  });

export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("documents")
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().min(1).max(200),
        description: z.string().max(2000).optional(),
        category: z.enum(DOC_CATEGORIES).default("other"),
        storage_path: z.string().min(1),
        file_name: z.string().min(1),
        file_size: z.number().int().nonnegative().default(0),
        mime_type: z.string().max(200).optional(),
        doc_date: z.string().optional(),
        expense_id: z.string().uuid().optional(),
        is_private: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!data.storage_path.startsWith(`${context.userId}/`)) {
      throw new Error("Invalid storage path");
    }
    const { data: row, error } = await context.supabase
      .from("documents")
      .insert({ ...data, doc_date: data.doc_date || null, user_id: context.userId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        title: z.string().min(1).max(200).optional(),
        description: z.string().max(2000).nullable().optional(),
        category: z.enum(DOC_CATEGORIES).optional(),
        doc_date: z.string().nullable().optional(),
        expense_id: z.string().uuid().nullable().optional(),
        is_private: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase.from("documents").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), purge: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!data.purge) {
      const { error } = await context.supabase
        .from("documents")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { data: row } = await context.supabase
      .from("documents")
      .select("storage_path")
      .eq("id", data.id)
      .maybeSingle();
    if (row?.storage_path) {
      await context.supabase.storage.from(DOC_BUCKET).remove([row.storage_path]);
    }
    const { error } = await context.supabase.from("documents").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getDocumentLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("documents")
      .select("storage_path, file_name")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    const { data: signed, error: sErr } = await context.supabase.storage
      .from(DOC_BUCKET)
      .createSignedUrl(row.storage_path, 60 * 10);
    if (sErr) throw new Error(sErr.message);
    return { url: signed.signedUrl, fileName: row.file_name };
  });
