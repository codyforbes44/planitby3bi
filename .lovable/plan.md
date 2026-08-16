# Slack support for Jessica (real-time, custom Slack app)

Give Jessica the same command abilities in Slack that she already has over
email and voice: post in `#plan-it`, answer DMs, and run `add` / `upd` / `del`
commands against your data — reusing the existing shared command router, so
there is one vocabulary across all three channels.

## One note before we start

You chose real-time events, which requires a **custom Slack app** (the managed
Slack connector cannot receive events). A custom app and the current Slack
connection cannot coexist, so:

- The bot identity becomes the custom app's bot user, which I'll name
  **Jessica** with her avatar — that is what posts in `#plan-it` and DMs.
  The `planit.cron@gmail.com` Slack membership stays as her workspace seat, but
  a separate connector login is no longer needed for posting.
- After the custom app is installed and verified, the existing "Cody's Slack"
  connection should be disconnected so there's only one Slack path.

If you'd rather keep the managed connector and accept ~15-minute polling, say
so and I'll switch the plan.

## How it will work

1. Slack sends every message in `#plan-it`, every DM to Jessica, and every
   `@Jessica` mention to a new public endpoint in the app.
2. The request signature is verified against Slack's signing secret; anything
   unsigned or replayed is rejected.
3. The Slack user's email is looked up and matched to a registered user's
   profile email. Unknown senders get a short "I don't recognize this account"
   reply and are logged.
4. The message text is parsed by the existing command router — same verbs
   (`add`, `upd`, `del`), same categories (`todo`, `wf-task`, `expense-re`,
   `vault`, `document-bill`, appointments, grocery, contacts, calls…), same
   `Amount:` / `Due:` / `Notes:` field extraction.
5. `add` creates the item. `upd` / `del` match by title; an ambiguous match
   posts a numbered candidate list in-thread so you can reply with a number.
6. Files shared with a message are downloaded and stored in Documents, then
   summarized exactly like an upload — `document-<category>` files to that
   category or app area.
7. Jessica replies in-thread with what was created, updated, or deleted, adds a
   check reaction on success, and every message is recorded in an intake log.
8. Unrecognized text in `#plan-it` is ignored unless it mentions Jessica; a
   mention with no valid command gets the command cheat-sheet.

## Huddles

Slack does not expose an API for joining or speaking in huddles, so Jessica
cannot participate in one programmatically. What she can do is post huddle
context: when a huddle starts in `#plan-it` she can drop a summary of today's
items, and after it you can paste notes with `add todo` / `add wf-task` lines
and she'll create them. Her live voice channel remains the app mic and her
phone number.

## What you'll need to do

I'll generate a ready-to-paste Slack app manifest with the endpoint URL, scopes,
and event subscriptions already filled in. You create the app from that
manifest, then give me the **Bot User OAuth Token** and **Signing Secret**,
which I'll store as secrets. Then we disconnect the old Slack connection.

## Technical notes

- `src/routes/api/public/slack-events.ts` — POST handler: URL-verification
  challenge, HMAC-SHA256 signature check over the raw body with a 5-minute
  timestamp window and timing-safe compare, `X-Slack-Retry-Num` /
  `event_id` de-dupe, immediate 200 ack.
- `src/lib/slack.server.ts` — `slackFetch` against `https://slack.com/api`
  with `SLACK_BOT_TOKEN`; helpers for `chat.postMessage` (thread replies),
  `reactions.add`, `users.info`/`users.lookupByEmail`, `conversations.info`,
  and file download via `files.info` + `url_private_download`. Checks
  `res.ok` then the payload's `ok` field and surfaces Slack's error text.
- `src/lib/slack-intake.server.ts` — mirrors `email-intake.server.ts`: sender to
  user resolution on `profiles.email` (service-role client), `parseCommand` +
  `buildDraft` + `executeCommand` from the shared router, file handling reusing
  the documents upload + `summarizeDocument` path, `NeedsChoiceError` and
  `MissingFieldsError` rendered as thread replies.
- Scope gate: act only on `channel` matching the resolved `#plan-it` channel id
  (stored in a settings/env value) or on `channel_type` `im`; ignore
  `bot_id`/`subtype` messages to avoid loops.
- Migration: `slack_intake_log` (slack event id unique, channel, slack_user,
  user_id, text, command, status, detail, created_at) with RLS — owners read
  their own rows, admins read all, writes service-role only — plus GRANTs.
- `src/lib/slack-intake.functions.ts` + a Slack tab in
  `src/components/gmail-panel.tsx`: recent Slack activity list and a test-post
  action, mobile-first.
- Voice/agent parity: add `send_slack_message` (post to `#plan-it` or a DM) to
  `src/routes/api/public/agent-tools.ts`, register it in
  `src/routes/api/public/agent-sync.ts`, and note Slack in the system prompt so
  Jessica can be asked out loud to post an update.
- `docs/elevenlabs-setup.md` and `docs/slack-setup.md`: manifest, scopes
  (`app_mentions:read`, `channels:history`, `im:history`, `chat:write`,
  `reactions:write`, `files:read`, `users:read`, `users:read.email`), and the
  secrets checklist.
