import { SITE_URL } from "@/lib/site";

export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.jpg?v=3bi-1`;

export interface PageMetaInput {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  ogType?: "website" | "article" | "product";
  noindex?: boolean;
}

/**
 * Single source of truth for per-route head metadata.
 * Leaf routes own og:image; the root must not set one (root meta
 * concatenates into every match and would override per-page images).
 */
export function pageMeta({
  title,
  description,
  path,
  image = DEFAULT_OG_IMAGE,
  ogType = "website",
  noindex = false,
}: PageMetaInput) {
  const url = `${SITE_URL}${path}`;
  const meta: Array<Record<string, string>> = [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: ogType },
    { property: "og:url", content: url },
    ...(image ? [{ property: "og:image", content: image }] : []),
    ...(image === DEFAULT_OG_IMAGE
      ? [
          { property: "og:image:width", content: "1200" },
          { property: "og:image:height", content: "630" },
          { property: "og:image:alt", content: "plan.It by 3ʙɪ — your calm operating system for daily life" },
        ]
      : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    ...(image ? [{ name: "twitter:image", content: image }] : []),
  ];
  if (noindex) meta.push({ name: "robots", content: "noindex, nofollow" });
  return {
    meta,
    links: [{ rel: "canonical", href: url }],
  };
}

/**
 * Public, indexable marketing/legal routes. Keep this list as the
 * single source the sitemap and SEO helpers read from.
 */
export const PUBLIC_ROUTES: Array<{
  path: string;
  changefreq: "weekly" | "monthly" | "yearly";
  priority: string;
}> = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/features", changefreq: "monthly", priority: "0.9" },
  { path: "/pricing", changefreq: "monthly", priority: "0.9" },
  { path: "/about", changefreq: "monthly", priority: "0.6" },
  { path: "/contact", changefreq: "monthly", priority: "0.6" },
  { path: "/magnolia", changefreq: "monthly", priority: "0.7" },
  { path: "/changelog", changefreq: "weekly", priority: "0.5" },
  { path: "/guides/pomodoro-technique", changefreq: "monthly", priority: "0.6" },
  { path: "/legal/terms", changefreq: "yearly", priority: "0.3" },
  { path: "/legal/privacy", changefreq: "yearly", priority: "0.3" },
  { path: "/legal/cookies", changefreq: "yearly", priority: "0.3" },
  { path: "/legal/refund", changefreq: "yearly", priority: "0.3" },
  { path: "/legal/acceptable-use", changefreq: "yearly", priority: "0.3" },
  { path: "/legal/dpa", changefreq: "yearly", priority: "0.3" },
];

/**
 * Lightweight head() for private app routes: sets tab title and noindex.
 * Use for /_authenticated/* pages that should never be crawled.
 */
export function appMeta(title: string) {
  const pageTitle = `${title} \u2014 plan.It`;
  const description = `Manage your ${title.toLowerCase()} in your private plan.It workspace.`;
  return {
    meta: [
      { title: pageTitle },
      { name: "description", content: description },
      { property: "og:title", content: pageTitle },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  };
}