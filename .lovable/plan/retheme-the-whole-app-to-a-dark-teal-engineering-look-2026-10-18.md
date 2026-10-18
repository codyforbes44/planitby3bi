# Retheme the whole app to a dark teal "engineering" look

Match the reference: near-black navy background, faint grid lines, soft teal glow, bright cyan buttons and highlights, crisp geometric headings, monospace small labels.

## What changes
- **Colors (everywhere at once)**: replace the warm cream/terracotta palette with:
  - Background deep navy-black (~#060B12), cards slightly lighter (~#0B131C), borders thin blue-gray (~#1A2633)
  - Primary cyan (~#16B8D4) with dark text on buttons; teal accent for highlights
  - Body text soft white; muted text cool gray
  - Charts, sidebar, focus rings, alert colors updated to match
- **Dark by default**: the app opens in this dark look on every page (marketing and signed-in). Existing light mode keeps a matching cool light variant so nothing breaks.
- **Fonts**: headings switch from the serif to Space Grotesk; body to DM Sans–style clean sans (Inter-like look of reference via "Inter Tight" avoided — use DM Sans); small eyebrow labels, emails, phone numbers and keyboard hints use JetBrains Mono with wide letter spacing.
- **Background texture**: subtle grid pattern plus a soft teal radial glow behind the homepage and public page headers (replaces the cream paper texture and photo hero overlay tint).
- **Buttons**: primary = solid cyan, slightly rounded; secondary/outline = transparent with thin border, like "Explore services".
- **Header/nav**: translucent dark bar with hairline bottom border, as in the reference.
- **Sweep of all pages**: find spots with hard-coded colors (amber branding on marketing pages, PDF-unrelated UI badges, calendar chips, avatar rings) and switch them to the new tokens. Exported PDF reports are left as-is unless you want them restyled too.
- Highlight word in hero headlines (e.g. "plan.It") rendered in cyan like "engineering".

## Technical details
- `src/styles.css`: rewrite `:root` and `.dark` oklch tokens; swap `--font-sans`/`--font-serif` (keep the `font-serif` utility name pointing at Space Grotesk to avoid touching every file); add `--font-mono`; add `grid-bg` and `glow` utilities; replace `.paper`.
- `src/routes/__root.tsx`: add Google Fonts link (Space Grotesk, DM Sans, JetBrains Mono) and `class="dark"` on `<html>`; update theme-color meta.
- `marketing-layout.tsx`, `marketing-nav.tsx`, `marketing-footer.tsx`, `index.tsx` and public pages: grid/glow hero, mono eyebrow, remove amber hardcodes.
- `rg` for `amber-|orange-|bg-white|text-white|bg-black|#[0-9a-f]{6}` in `src/components` and `src/routes` and convert to tokens.
- Verify with Playwright screenshots at 390px and 1280px on `/`, `/pricing`, `/today`, `/calendar`, `/expenses`.
