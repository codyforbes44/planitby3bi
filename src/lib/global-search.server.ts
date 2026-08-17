/**
 * Cross-category keyword search used by Jessica's Slack "find" command.
 * Runs one narrow query per category and returns compact, summarizable hits.
 * Private/vault content is never included: Slack channels can have other members.
 */
import type { Admin } from "@/lib/command-exec.server";

export type SearchHit = {
  category: string;
  label: string;
  detail: string;
};

export type SearchResult = {
  term: string;
  total: number;
  groups: { category: string; hits: SearchHit[] }[];
};

const LIMIT_PER_CATEGORY = 5;

function money(n: number | null | undefined): string {
  if (n == null) return "";
  return `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function day(v: string | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Search every non-private category the user owns for `term`. */
export async function searchEverything(
  s: Admin,
  userId: string,
  term: string,
): Promise<SearchResult> {
  const q = term.trim();
  if (!q) return { term, total: 0, groups: [] };
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const base = (table: string, col: string) =>
    s
      .from(table)
      .select("*")
      .eq("user_id", userId)
      .eq("is_private", false)
      .ilike(col, like)
      .limit(LIMIT_PER_CATEGORY);

  const [areas, tasks, priorities, expenses, appointments, grocery, contacts, calls, documents] =
    await Promise.all([
      s.from("task_areas").select("slug,name").eq("user_id", userId),
      base("tasks", "title").is("deleted_at", null),
      base("priorities", "title").is("deleted_at", null),
      base("expenses", "name"),
      base("appointments", "title").is("deleted_at", null),
      base("grocery_items", "name"),
      base("contacts", "name").is("deleted_at", null),
      base("calls", "contact_name"),
      base("documents", "title").is("deleted_at", null),
    ]);

  const areaName = new Map<string, string>(
    ((areas.data ?? []) as any[]).map((a) => [a.slug, a.name]),
  );
  areaName.set("todo", areaName.get("todo") ?? "To-do");

  const groups: { category: string; hits: SearchHit[] }[] = [];
  const push = (category: string, rows: any[] | null, map: (r: any) => SearchHit) => {
    const hits = (rows ?? []).map(map);
    if (hits.length) groups.push({ category, hits });
  };

  // Tasks split by their area so "house"/"business" style areas read clearly.
  const taskRows = (tasks.data ?? []) as any[];
  const byArea = new Map<string, any[]>();
  for (const r of taskRows) {
    const key = r.area ?? "todo";
    byArea.set(key, [...(byArea.get(key) ?? []), r]);
  }
  for (const [slug, rows] of byArea) {
    push(areaName.get(slug) ?? slug, rows, (r) => ({
      category: areaName.get(slug) ?? slug,
      label: r.title,
      detail: [r.done ? "done" : "open", day(r.due_date) && `due ${day(r.due_date)}`, r.project]
        .filter(Boolean)
        .join(" · "),
    }));
  }

  push("Priorities", priorities.data as any[], (r) => ({
    category: "Priorities",
    label: r.title,
    detail: [r.done ? "done" : "open", day(r.due_date) && `due ${day(r.due_date)}`]
      .filter(Boolean)
      .join(" · "),
  }));
  push("Expenses", expenses.data as any[], (r) => ({
    category: "Expenses",
    label: r.name,
    detail: [
      money(r.amount),
      r.paid ? "paid" : "unpaid",
      day(r.due_date) && `due ${day(r.due_date)}`,
      r.reimbursable && "reimbursable",
      r.archived_at && "archived",
      r.payment_account_name &&
        `${r.payment_account_name}${r.payment_account_last4 ? ` ••${r.payment_account_last4}` : ""}`,
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  push("Appointments", appointments.data as any[], (r) => ({
    category: "Appointments",
    label: r.title,
    detail: [day(r.starts_at), r.location].filter(Boolean).join(" · "),
  }));
  push("Grocery", grocery.data as any[], (r) => ({
    category: "Grocery",
    label: r.name,
    detail: [r.qty ? `qty ${r.qty}` : "", r.checked ? "checked" : "needed", r.category]
      .filter(Boolean)
      .join(" · "),
  }));
  push("Contacts", contacts.data as any[], (r) => ({
    category: "Contacts",
    label: r.name,
    detail: [r.phone, r.label].filter(Boolean).join(" · "),
  }));
  push("Calls", calls.data as any[], (r) => ({
    category: "Calls",
    label: r.contact_name,
    detail: [r.status, day(r.scheduled_at) && `scheduled ${day(r.scheduled_at)}`, r.purpose]
      .filter(Boolean)
      .join(" · "),
  }));
  push("Documents", documents.data as any[], (r) => ({
    category: "Documents",
    label: r.title,
    detail: [r.category, day(r.doc_date || r.created_at)].filter(Boolean).join(" · "),
  }));

  const total = groups.reduce((n, g) => n + g.hits.length, 0);
  return { term: q, total, groups };
}

/** Format a search result as a single Slack reply. */
export function formatSearchReply(result: SearchResult): string {
  if (!result.total) {
    return `I searched every category and found nothing matching “${result.term}”. Try a shorter word or a different spelling.`;
  }
  const lines = result.groups.map((g) => {
    const items = g.hits
      .map((h) => `   • ${h.label}${h.detail ? ` — ${h.detail}` : ""}`)
      .join("\n");
    return `*${g.category}* (${g.hits.length})\n${items}`;
  });
  return [
    `Found ${result.total} match${result.total === 1 ? "" : "es"} for “${result.term}” across ${result.groups.length} categor${result.groups.length === 1 ? "y" : "ies"}:`,
    ...lines,
  ].join("\n");
}
