import { createFileRoute } from "@tanstack/react-router";
import { SITE_URL } from "@/lib/site";
import { CHANGELOG } from "@/content/changelog";

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/changelog.xml")({
  server: {
    handlers: {
      GET: async () => {
        const items = CHANGELOG.map((e) => {
          const link = `${SITE_URL}/changelog#v${e.version}`;
          const desc = e.items.map((i) => `• ${i}`).join("\n");
          return [
            `    <item>`,
            `      <title>${escapeXml(`v${e.version} — ${e.title}`)}</title>`,
            `      <link>${link}</link>`,
            `      <guid isPermaLink="false">planit-changelog-${e.version}</guid>`,
            `      <pubDate>${new Date(e.isoDate).toUTCString()}</pubDate>`,
            `      <category>${escapeXml(e.tag)}</category>`,
            `      <description>${escapeXml(desc)}</description>`,
            `    </item>`,
          ].join("\n");
        });
        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
          `  <channel>`,
          `    <title>plan.It Changelog</title>`,
          `    <link>${SITE_URL}/changelog</link>`,
          `    <description>What's new in plan.It.</description>`,
          `    <language>en-us</language>`,
          `    <atom:link href="${SITE_URL}/changelog.xml" rel="self" type="application/rss+xml" />`,
          ...items,
          `  </channel>`,
          `</rss>`,
        ].join("\n");
        return new Response(xml, {
          headers: {
            "Content-Type": "application/rss+xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});