/**
 * Ranking + presentation helpers for resolving a spoken document reference
 * ("the water bill", "the maids proposal") to real rows.
 *
 * Pure functions so both the voice-agent dispatcher and the UI picker can share
 * the same ordering and the same human-readable candidate list.
 */

export type MatchableDocument = {
  id: string;
  title: string;
  file_name?: string | null;
  category?: string | null;
  description?: string | null;
  summary?: string | null;
  doc_date?: string | null;
  created_at?: string | null;
  [key: string]: any;
};

const norm = (v: string) => v.toLowerCase().trim().replace(/\s+/g, " ");

/** Higher is better; -1 means "no match at all". */
export function scoreDocument(doc: MatchableDocument, term: string): number {
  const t = norm(term);
  if (!t) return 0;
  const title = norm(doc.title ?? "");
  const file = norm(doc.file_name ?? "");
  const body = norm(`${doc.description ?? ""} ${doc.summary ?? ""}`);

  if (title === t) return 100;
  if (title.startsWith(t)) return 80;
  if (title.includes(t)) return 60;
  if (file.includes(t)) return 45;

  const words = t.split(" ").filter((w) => w.length > 2);
  if (words.length) {
    const hits = words.filter((w) => title.includes(w)).length;
    if (hits) return 30 + Math.round((hits / words.length) * 20);
    const bodyHits = words.filter((w) => body.includes(w)).length;
    if (bodyHits === words.length) return 20;
    if (bodyHits) return 10;
  }
  return -1;
}

/** Best matches first, then newest. Non-matching rows are dropped. */
export function rankDocuments<T extends MatchableDocument>(
  docs: T[],
  term: string,
  limit = 5,
): T[] {
  return docs
    .map((doc) => ({ doc, score: scoreDocument(doc, term) }))
    .filter((r) => r.score >= 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        String(b.doc.doc_date ?? b.doc.created_at ?? "").localeCompare(
          String(a.doc.doc_date ?? a.doc.created_at ?? ""),
        ),
    )
    .map((r) => r.doc)
    .slice(0, limit);
}

/** True when the top match is clearly ahead of the runner-up. */
export function hasClearWinner(docs: MatchableDocument[], term: string): boolean {
  if (docs.length <= 1) return docs.length === 1;
  const [a, b] = docs;
  return scoreDocument(a, term) - scoreDocument(b, term) >= 20;
}

export function formatDocDate(doc: MatchableDocument): string | null {
  const raw = doc.doc_date ?? doc.created_at;
  if (!raw) return null;
  const d = new Date(String(raw).length <= 10 ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shortSummary(doc: MatchableDocument, max = 120): string | null {
  const raw = (doc.summary ?? doc.description ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  return raw.length > max ? `${raw.slice(0, max - 1).trimEnd()}…` : raw;
}

/** One compact line per candidate, safe for the agent to read aloud. */
export function describeCandidate(doc: MatchableDocument, index?: number): string {
  const date = formatDocDate(doc);
  const summary = shortSummary(doc, 90);
  const parts = [
    typeof index === "number" ? `${index + 1}) ${doc.title}` : doc.title,
    date ? `dated ${date}` : null,
    doc.category ? String(doc.category) : null,
    summary,
  ].filter(Boolean);
  return parts.join(" — ");
}

/** Structured + spoken payload for an ambiguous reference. */
export function buildChoicePayload(term: string, candidates: MatchableDocument[]) {
  return {
    needs_choice: true,
    search: term,
    message:
      `Several documents match "${term}". Read these options and ask which one:\n` +
      candidates.map((d, i) => describeCandidate(d, i)).join("\n"),
    candidates: candidates.map((d) => ({
      id: d.id,
      title: d.title,
      file_name: d.file_name ?? null,
      category: d.category ?? null,
      date: formatDocDate(d),
      summary: shortSummary(d),
    })),
  };
}

export class AmbiguousDocumentError extends Error {
  payload: ReturnType<typeof buildChoicePayload>;
  constructor(term: string, candidates: MatchableDocument[]) {
    const payload = buildChoicePayload(term, candidates);
    super(payload.message);
    this.name = "AmbiguousDocumentError";
    this.payload = payload;
  }
}
