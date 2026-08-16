import { describe, it, expect } from "vitest";
import { rankDocuments, hasClearWinner, buildChoicePayload } from "@/lib/document-match";
const docs = [
  { id: "1", title: "Water bill August", doc_date: "2026-08-01", summary: "Amount due $84.20" },
  { id: "2", title: "Water bill July", doc_date: "2026-07-01", summary: "Amount due $79" },
  { id: "3", title: "Magnolia Maids proposal", created_at: "2026-06-01T00:00:00Z", summary: "35/65 split" },
];
describe("document matching", () => {
  it("ranks exact/prefix titles first and drops non-matches", () => {
    const r = rankDocuments(docs, "water bill");
    expect(r.map((d) => d.id)).toEqual(["1", "2"]);
  });
  it("detects clear winner", () => {
    expect(hasClearWinner(rankDocuments(docs, "magnolia"), "magnolia")).toBe(true);
    expect(hasClearWinner(rankDocuments(docs, "water bill"), "water bill")).toBe(false);
  });
  it("builds a speakable choice payload with dates and summaries", () => {
    const p = buildChoicePayload("water bill", rankDocuments(docs, "water bill"));
    expect(p.candidates[0].date).toContain("Aug");
    expect(p.message).toContain("1) Water bill August");
    expect(p.message).toContain("$84.20");
  });
});
