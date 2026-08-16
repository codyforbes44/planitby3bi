# Slack setup — Jessica's custom Slack app

Real-time Slack support uses a **custom Slack app** (the managed Slack
connector cannot receive events). Once this app is installed, disconnect the
old Slack connection in Connectors so there is only one Slack path.

## 1. Create the app from this manifest

Go to https://api.slack.com/apps → **Create New App** → **From an app manifest**,
pick the workspace, and paste:

```json
{
  "display_information": {
    "name": "Jessica",
    "description": "plan.It assistant — turns Slack messages into tasks, expenses, documents and more.",
    "background_color": "#1f2933"
  },
  "features": {
    "bot_user": { "display_name": "Jessica", "always_online": true }
  },
  "oauth_config": {
    "scopes": {
      "bot": [
        "app_mentions:read",
        "channels:history",
        "channels:read",
        "groups:history",
        "groups:read",
        "im:history",
        "im:read",
        "im:write",
        "chat:write",
        "reactions:write",
        "files:read",
        "users:read",
        "users:read.email"
      ]
    }
  },
  "settings": {
    "event_subscriptions": {
      "request_url": "https://planit-me.lovable.app/api/public/slack-events",
      "bot_events": ["message.channels", "message.groups", "message.im", "app_mention"]
    },
    "org_deploy_enabled": false,
    "socket_mode_enabled": false,
    "token_rotation_enabled": false
  }
}
```

Install the app to the workspace, then invite it to the channel:
`/invite @Jessica` in **#plan-it**.

## 2. Store the credentials

From the app's settings copy:

- **Bot User OAuth Token** (`xoxb-…`, under OAuth & Permissions) → secret
  `SLACK_BOT_TOKEN`
- **Signing Secret** (under Basic Information) → secret
  `SLACK_SIGNING_SECRET`

Optional: `SLACK_PLANIT_CHANNEL_ID` pins the channel by id instead of resolving
`#plan-it` by name.

## 3. Verify

Open the app header → mail icon → **Slack** tab. It shows the connected bot and
whether `#plan-it` was found, and can post a test message. Then in Slack:

```
add todo: call the bank
add wf-task: order brake pads
add expense-re
Amount: 84.20
Notes: parts run
```

Jessica replies in-thread, reacts with ✅, and every message is listed in the
Slack tab's activity feed.

## Command vocabulary

Identical to email subjects and voice phrases: verbs `add` / `upd` / `del`
plus a category — `todo`, `task`, `<area>-task` (`mm-task`, `wf-task`),
`priority`, `expense`, `expense-re`, `appointment`, `grocery`, `contact`,
`call`, `vault`, `document-<category>`. Fields can be given as body lines:
`Amount:`, `Due:`, `Category:`, `Notes:`.

Files shared with a `document-*` message are stored in Documents and
summarized; files on any other command are stored and attached to the item
that was created.

## Scope

Jessica acts on messages in **#plan-it** and on **direct messages** to her. In
#plan-it she stays silent unless the message is a recognised command or
mentions her. The Slack user's email must match a registered plan.It profile
email; unknown senders are logged and refused.

## Huddles

Slack exposes no API for joining or speaking in huddles, so Jessica cannot
participate in one. She can post huddle context or turn pasted notes into
items. Live voice stays in the app mic and on +1 (817) 533-8844.
