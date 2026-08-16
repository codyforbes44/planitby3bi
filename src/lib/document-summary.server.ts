/**
 * Structured document summaries.
 *
 * A summary is generated once per stored file (on upload, or on demand) and
 * cached on the `documents` row, so follow-up questions — from the app or the
 * voice agent — answer from the cached digest instead of re-uploading and
 * re-reading the whole file every time.
 */

export const SUMMARY_MODEL = "google/gemini-3.6-flash";

export type DocumentSummary = {
  headline: string;
  summary: string;
  doc_type?: string | null;
  parties?: string[];
  amounts?: Array<{ label: string; value: string }>;
  dates?: Array<{ label: string; value: string }>;
  reference_numbers?: Array<{ label: string; value: string }>;
  action_items?: string[];
  key_points?: string[];
};

const TEXT_MIMES = /^(text\/|application\/(json|csv|xml))/i;

export function isSummarizableMime(mime: string | null | undefined): boolean {
  const m = mime ?? "";
  return TEXT_MIMES.test(m) || m.startsWith("image/") || m === "application/pdf";
}

/** Build the multimodal content blocks the gateway accepts for this file type. */
export function buildFileContent(input: {
  bytes: Uint8Array;
  mime: string;
  fileName: string;
  prompt: string;
}): any[] {
  const { bytes, mime, fileName, prompt } = input;
  if (!bytes.length) throw new Error("document file is empty");
  if (TEXT_MIMES.test(mime)) {
    const text = new TextDecoder().decode(bytes).slice(0, 120_000);
    return [{ type: "text", text: `${prompt}\n\n--- ${fileName} ---\n${text}` }];
  }
  if (mime.startsWith("image/")) {
    return [
      { type: "text", text: prompt },
      {
        type: "image_url",
        image_url: { url: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}` },
      },
    ];
  }
  if (mime === "application/pdf") {
    return [
      { type: "text", text: prompt },
      {
        type: "file",
        file: {
          filename: fileName,
          file_data: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`,
        },
      },
    ];
  }
  throw new Error(
    `This file type (${mime}) can't be read directly. Only PDFs, images, and plain-text files can be analysed — use the download link instead.`,
  );
}

const SUMMARY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    headline: { type: "string", description: "One short line naming what this document is." },
    summary: {
      type: "string",
      description: "2-4 sentence plain-language recap, spoken-friendly.",
    },
    doc_type: {
      type: "string",
      description: "e.g. utility bill, invoice, receipt, contract, statement, ID, medical record",
    },
    parties: { type: "array", items: { type: "string" } },
    amounts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { label: { type: "string" }, value: { type: "string" } },
        required: ["label", "value"],
      },
    },
    dates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { label: { type: "string" }, value: { type: "string" } },
        required: ["label", "value"],
      },
    },
    reference_numbers: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { label: { type: "string" }, value: { type: "string" } },
        required: ["label", "value"],
      },
    },
    action_items: { type: "array", items: { type: "string" } },
    key_points: { type: "array", items: { type: "string" } },
  },
  required: ["headline", "summary"],
};

async function gateway(body: unknown): Promise<any> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("AI is not configured");
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI document read failed [${res.status}]: ${text.slice(0, 500)}`);
  }
  return res.json();
}

/** Ask the model for a strict JSON digest of the file. */
export async function generateDocumentSummary(input: {
  bytes: Uint8Array;
  mime: string;
  fileName: string;
  title?: string | null;
}): Promise<DocumentSummary> {
  const content = buildFileContent({
    bytes: bytes(input),
    mime: input.mime,
    fileName: input.fileName,
    prompt:
      `Summarize this document${input.title ? ` titled "${input.title}"` : ""}. ` +
      "Capture every amount, due/effective date, deadline, party, account or reference number, and required action. " +
      "Leave a field out entirely when the document does not contain it — never guess.",
  });

  const out = await gateway({
    model: SUMMARY_MODEL,
    messages: [
      {
        role: "system",
        content:
          "You extract structured digests of personal-finance and household documents. Be exact with numbers and dates, and never invent details that are not in the document.",
      },
      { role: "user", content },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "document_summary", strict: false, schema: SUMMARY_SCHEMA },
    },
  });

  const raw = out?.choices?.[0]?.message?.content;
  if (!raw) throw new Error("AI returned no summary for this document");
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    parsed = m ? JSON.parse(m[0]) : { headline: input.title ?? input.fileName, summary: text };
  }
  if (!parsed?.summary) throw new Error("AI summary was empty");
  return parsed as DocumentSummary;
}

function bytes(input: { bytes: Uint8Array }): Uint8Array {
  return input.bytes;
}

/** Flatten a structured summary into the compact text the voice agent reads. */
export function summaryToText(s: DocumentSummary): string {
  const lines: string[] = [];
  if (s.headline) lines.push(s.headline);
  if (s.summary) lines.push(s.summary);
  const pairs = (
    label: string,
    rows?: Array<{ label: string; value: string }>,
  ) => {
    if (rows?.length) lines.push(`${label}: ${rows.map((r) => `${r.label} ${r.value}`).join("; ")}`);
  };
  pairs("Amounts", s.amounts);
  pairs("Dates", s.dates);
  pairs("References", s.reference_numbers);
  if (s.parties?.length) lines.push(`Parties: ${s.parties.join(", ")}`);
  if (s.action_items?.length) lines.push(`To do: ${s.action_items.join("; ")}`);
  if (s.key_points?.length) lines.push(`Notes: ${s.key_points.join("; ")}`);
  return lines.join("\n");
}

/** Answer a question using only the cached digest — no file re-download. */
export async function answerFromSummary(input: {
  question: string;
  title: string;
  summary: DocumentSummary;
}): Promise<string> {
  const out = await gateway({
    model: SUMMARY_MODEL,
    messages: [
      {
        role: "system",
        content:
          "Answer from the provided document digest only, in plain spoken language under 120 words. If the digest does not contain the answer, reply exactly: NOT_IN_SUMMARY",
      },
      {
        role: "user",
        content: `Document: ${input.title}\n\nDigest:\n${summaryToText(input.summary)}\n\nQuestion: ${input.question}`,
      },
    ],
  });
  const answer = out?.choices?.[0]?.message?.content;
  return typeof answer === "string" ? answer.trim() : "NOT_IN_SUMMARY";
}
