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

// ---------------------------------------------------------------------------
// Buckets (user-defined folders, optionally tied to an app category)
// ---------------------------------------------------------------------------

export const listDocumentBuckets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("document_buckets")
      .select("*")
      .order("position", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createDocumentBucket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().min(1).max(80),
        description: z.string().max(500).optional(),
        area_slug: z.string().max(60).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { count } = await context.supabase
      .from("document_buckets")
      .select("id", { count: "exact", head: true });
    const { data: row, error } = await context.supabase
      .from("document_buckets")
      .insert({
        user_id: context.userId,
        name: data.name.trim(),
        description: data.description?.trim() || null,
        area_slug: data.area_slug || null,
        position: count ?? 0,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateDocumentBucket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        name: z.string().min(1).max(80).optional(),
        description: z.string().max(500).nullable().optional(),
        area_slug: z.string().max(60).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase
      .from("document_buckets")
      .update({
        ...patch,
        ...(patch.name ? { name: patch.name.trim() } : {}),
        ...("area_slug" in patch ? { area_slug: patch.area_slug || null } : {}),
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Deleting a bucket keeps its documents — they simply become unfiled. */
export const deleteDocumentBucket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("document_buckets")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Move one document into a bucket (or out of every bucket when null). */
export const setDocumentBucket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), bucket_id: z.string().uuid().nullable() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("documents")
      .update({ bucket_id: data.bucket_id })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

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
        bucket_id: z.string().uuid().nullable().optional(),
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
      .insert({
        ...data,
        doc_date: data.doc_date || null,
        bucket_id: data.bucket_id || null,
        user_id: context.userId,
      })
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
        bucket_id: z.string().uuid().nullable().optional(),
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

// ---------------------------------------------------------------------------
// Summary versions
// ---------------------------------------------------------------------------

/** Every archived digest for one document, newest version first. */
export const listSummaryVersions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ document_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("document_summary_versions")
      .select("id,version,summary,summary_json,summary_model,created_at")
      .eq("document_id", data.document_id)
      .order("version", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Make an older archived digest the active one again (without re-reading the file). */
export const restoreSummaryVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ document_id: z.string().uuid(), version: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: v, error } = await context.supabase
      .from("document_summary_versions")
      .select("summary,summary_json,summary_model")
      .eq("document_id", data.document_id)
      .eq("version", data.version)
      .single();
    if (error) throw new Error(error.message);
    const { error: uErr } = await context.supabase
      .from("documents")
      .update({
        summary: v.summary,
        summary_json: v.summary_json,
        summary_model: v.summary_model,
        summary_error: null,
      })
      .eq("id", data.document_id);
    if (uErr) throw new Error(uErr.message);
    return { ok: true };
  });

// ---------------------------------------------------------------------------
// Actionable reminders
// ---------------------------------------------------------------------------

/** Extracted reminders for one document (or all documents when id is omitted). */
export const listActionables = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        document_id: z.string().uuid().optional(),
        status: z.enum(["pending", "confirmed", "dismissed", "all"]).default("pending"),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("document_actionables")
      .select("*")
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true });
    if (data.document_id) q = q.eq("document_id", data.document_id);
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Edit a suggested reminder before confirming it. */
export const updateActionable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        title: z.string().min(1).max(160).optional(),
        detail: z.string().max(600).nullable().optional(),
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        due_time: z.string().regex(/^\d{1,2}:\d{2}$/).nullable().optional(),
        lead_days: z.number().int().min(0).max(365).optional(),
        kind: z.enum(ACTIONABLE_KINDS).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const payload = { ...patch, ...("due_time" in patch ? { all_day: !patch.due_time } : {}) };
    const { error } = await context.supabase
      .from("document_actionables")
      .update(payload)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const dismissActionable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), dismissed: z.boolean().default(true) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("document_actionables")
      .update({ status: data.dismissed ? "dismissed" : "pending" })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Confirm a suggested reminder: creates a real appointment (which best-effort
 * syncs to the user's Google Calendar), links it back to the document, and marks
 * the suggestion confirmed. `lead_days` shifts the reminder earlier than the
 * document's date — e.g. a 60-day notice window lands 60 days before the deadline.
 */
export const confirmActionable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        due_time: z.string().regex(/^\d{1,2}:\d{2}$/).nullable().optional(),
        use_lead_days: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: a, error } = await context.supabase
      .from("document_actionables")
      .select("*, documents(id,title)")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);

    const date = data.due_date ?? a.due_date;
    if (!date) {
      throw new Error("Pick a date for this reminder before sending it to your calendar.");
    }
    const time = data.due_time === undefined ? a.due_time : data.due_time;

    // Shift earlier by the notice window when one was extracted.
    const base = new Date(`${date}T00:00:00Z`);
    if (data.use_lead_days && a.lead_days > 0) {
      base.setUTCDate(base.getUTCDate() - a.lead_days);
    }
    const day = base.toISOString().slice(0, 10);
    const allDay = !time;
    const startsAt = allDay
      ? `${day}T09:00:00.000Z`
      : new Date(`${day}T${time!.padStart(5, "0")}:00`).toISOString();

    const docTitle = (a as any).documents?.title ?? "document";
    const notes = [a.detail, `From document: ${docTitle}`, a.lead_days > 0 && data.use_lead_days
      ? `Advance reminder — deadline is ${date} (${a.lead_days}-day notice).`
      : null]
      .filter(Boolean)
      .join("\n");

    const { data: appt, error: iErr } = await context.supabase
      .from("appointments")
      .insert({
        user_id: context.userId,
        title: a.title,
        notes,
        starts_at: startsAt,
        all_day: allDay,
        recurrence: "none",
        is_private: false,
      })
      .select("id")
      .single();
    if (iErr) throw new Error(iErr.message);

    let synced = false;
    try {
      const { syncAppointmentToGoogle } = await import("./google-calendar.server");
      synced = !!(await syncAppointmentToGoogle(context.userId, appt.id));
    } catch (e) {
      console.error("google sync failed (non-fatal)", e);
    }

    await context.supabase
      .from("document_actionables")
      .update({ status: "confirmed", appointment_id: appt.id, due_date: date, due_time: time })
      .eq("id", a.id);

    // Keep the document attached to the appointment it produced.
    await context.supabase.from("document_links").insert({
      user_id: context.userId,
      document_id: a.document_id,
      entity_type: "appointments",
      entity_id: appt.id,
    });

    return { ok: true, appointment_id: appt.id, starts_at: startsAt, google_synced: synced };
  });

/** Re-run extraction against the current cached digest without re-reading the file. */
export const extractDocumentActionables = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ document_id: z.string().uuid(), timezone: z.string().max(64).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("documents")
      .select("id,title,summary_json,summary_version")
      .eq("id", data.document_id)
      .single();
    if (error) throw new Error(error.message);
    if (!row.summary_json) return { ok: false, error: "Summarize this document first." };

    const { extractActionables, actionableFingerprint } = await import("./document-summary.server");
    const items = await extractActionables({
      title: row.title,
      summary: row.summary_json as any,
      today: new Date().toISOString().slice(0, 10),
      timezone: data.timezone ?? null,
    });
    if (!items.length) return { ok: true, count: 0 };
    const { error: aErr } = await context.supabase.from("document_actionables").upsert(
      items.map((a) => ({
        user_id: context.userId,
        document_id: row.id,
        summary_version: row.summary_version ?? 1,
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
    if (aErr) throw new Error(aErr.message);
    return { ok: true, count: items.length };
  });
