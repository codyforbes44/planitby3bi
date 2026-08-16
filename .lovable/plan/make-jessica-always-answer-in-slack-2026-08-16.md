# Make Jessica always answer in Slack

Two things are blocking her, and both are confirmed from your workspace and the app data.

## What I verified

- Her bot token works: she authenticates as **jessica** in the **3bi** workspace with all the
  scopes she needs (history, chat:write, reactions, files, users:read.email).
- **No Slack event has ever reached the app.** Every row in the Slack activity log came from a
  manual read of the channel — none was produced by an incoming Slack event. That means Slack's
  Event Subscriptions request URL is not verified/enabled for the app yet, so DMs, mentions and
  channel messages never arrive.
- **She isn't in any channel, and no channel named `plan-it` is visible to her.** She can see
  `general`, `random`, `web3`, `magnolia` — all with membership `false`. If `plan-it` is private,
  she cannot see it until invited.
- **Your Slack identity doesn't match a plan.It account.** Slack reports your email as
  `c@3bi.io`, while the registered accounts are `codyforbes@gmail.com` and `mailby3bi@gmail.com`.
  So even once events arrive, commands from you would be refused as an unknown sender.

## What I'll change in the app

1. **Slack identity mapping.** A small admin-managed link table so a Slack user (or Slack email
   such as `c@3bi.io`) maps to a plan.It account. It resolves in this order: mapped Slack user id →
   mapped Slack email → Slack profile email matching a profile → refuse. Your Slack account gets
   pre-linked to `codyforbes@gmail.com`, so you're recognised immediately.
2. **Always respond.** Today she stays silent in a few cases (bot/subtype messages, unresolvable
   sender in a channel, unrecognised text in the channel, duplicate-event guard). New rule: any
   **DM** or **@mention** always gets a reply — recognised command, cheat-sheet, or a clear reason
   she can't act ("your Slack email isn't linked to a plan.It account; here's how to link it").
   Plain channel chatter that isn't a command and doesn't mention her stays quiet by design.
3. **Never fail silently.** Wrap the whole handler so any unexpected error still posts a short
   in-thread apology and logs the reason, and log *every* inbound event (including ignored ones)
   so the Slack tab shows arrivals even when she chooses not to speak.
4. **Channel resolution.** Accept the channel by id via a setting, fall back to name `plan-it`,
   and treat *any* channel she's a member of as in-scope for commands and mentions — so being
   invited anywhere is enough.
5. **Diagnostics in the Slack tab.** Show bot identity, granted scopes, channel memberships,
   whether an event has ever been received, and the exact request URL to paste into Slack, plus a
   "send test DM" button.

## What you'll need to do in Slack

1. Open the app at api.slack.com/apps → **Event Subscriptions** → set request URL to
   `https://planit-me.lovable.app/api/public/slack-events` and confirm it shows *Verified*, with
   bot events `message.im`, `message.channels`, `message.groups`, `app_mention` subscribed, then
   reinstall the app if Slack asks.
2. In the `plan-it` channel run `/invite @Jessica` (she's currently in no channel).
3. Send a DM saying `add todo: test from slack` — she should reply in-thread and add a ✅.

## Technical notes

- Migration: `slack_user_links` (slack_user_id unique, slack_email, user_id, created_by) with RLS
  (owner/admin read, service-role write) and GRANTs; seed the row linking `U07FAE9QXFF` /
  `c@3bi.io` to `codyforbes@gmail.com`'s user id.
- `src/lib/slack-intake.server.ts`: replace `userForSender` with a resolver using
  `slack_user_links` then `profiles.email`; restructure so `isDm || mentioned` guarantees a reply
  on every branch; outer try/catch posts a fallback message; log ignored events with
  `status: "ignored"`.
- `src/lib/slack.server.ts`: `planitChannelId()` falls back to any member channel; add
  `botDiagnostics()` returning `auth.test`, scopes header and membership list.
- `src/routes/api/public/slack-events.ts`: log receipt before handling, keep the 200 ack, keep
  signature verification and the `event_id` de-dupe (de-dupe stays, but never suppresses a reply
  for a first-time event).
- `src/lib/slack-intake.functions.ts` + `src/components/gmail-panel.tsx`: diagnostics panel and
  test-DM action, mobile-first.
- `docs/slack-setup.md`: add the Event Subscriptions verification checklist and identity linking.
