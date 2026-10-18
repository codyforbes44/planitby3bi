# New homepage share image

Make a new preview image that shows up when someone shares the homepage link in iMessage, Slack, X, LinkedIn, or Facebook.

## What it looks like
- Size 1200x630, the standard size for link previews. Nothing important sits near the edges, so square crops on some apps still look right.
- The site's dark navy background with the faint grid and a soft teal glow, matching the site.
- The teal ring-and-dot logo with "plan.It by 3ʙɪ" at top left.
- Headline: "Your calm operating system for daily life." The word "calm" is in cyan.
- A short supporting line: "Tasks, calendar, bills, documents — with an assistant you can talk to."
- On the right, a tilted preview card of the Today screen ("Right now", "Upcoming", "Assistant") so people see what the app is.
- A small cyan chip: "14-day free trial · no card" (using the real trial length from the app).
- Headings in Space Grotesk, the small label in the monospace font, same as the site.

## How it's built
- I lay it out as an exact page and screenshot it, so the text and logo come out sharp and spelled correctly, rather than generating it with AI.
- It replaces the current default share image, so the homepage and any page without its own image use it.
- I'll check it at full size, and as a small thumbnail like it shows in chat, before finishing.

## Technical details
- Render `/tmp/og/og.html` (inline logo SVG, Google Fonts, design tokens) with Playwright at 1200x630, dpr 1, save as `public/og-default.jpg` (quality ~90, under 300KB). Keep a copy of the old one in /tmp.
- Read `TRIAL_DAYS`/`APP_TAGLINE` from `src/lib/plans.ts` for the copy.
- Homepage `head()` already uses `DEFAULT_OG_IMAGE` (absolute `SITE_URL/og-default.jpg`); add `og:image:width/height/alt` and `twitter:card=summary_large_image` in `pageMeta` if they're missing. Add a `?v=` cache-buster so share sites fetch the new image.
