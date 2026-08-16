/**
 * App categories a document can be associated with.
 *
 * Built-in sections plus the user's own task areas (from `task_areas`), keyed by
 * a stable slug stored on `documents.area_slug` / `document_buckets.area_slug`.
 */
export const BUILT_IN_APP_CATEGORIES = [
  { slug: "expenses", name: "Expenses" },
  { slug: "appointments", name: "Appointments" },
  { slug: "priorities", name: "Priorities" },
  { slug: "calls", name: "Calls" },
  { slug: "contacts", name: "Contacts" },
  { slug: "grocery", name: "Grocery" },
] as const;

export type AppCategoryOption = { slug: string; name: string };

export function appCategoryOptions(
  areas: { slug: string; name: string }[],
): AppCategoryOption[] {
  const seen = new Set<string>();
  const out: AppCategoryOption[] = [];
  for (const c of [...BUILT_IN_APP_CATEGORIES, ...areas]) {
    if (seen.has(c.slug)) continue;
    seen.add(c.slug);
    out.push({ slug: c.slug, name: c.name });
  }
  return out;
}

export function appCategoryLabel(
  slug: string | null | undefined,
  options: AppCategoryOption[],
): string | null {
  if (!slug) return null;
  return options.find((o) => o.slug === slug)?.name ?? slug;
}
