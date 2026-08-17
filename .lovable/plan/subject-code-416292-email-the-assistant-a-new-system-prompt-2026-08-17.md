# Subject code `416292` — email the assistant a new system prompt entry

Give every registered user a way to update their own assistant's
instructions straight from email: send a message to the assistant inbox with
subject `416292`, and the body becomes a new block in Agent Studio's
Additional Instructions.

## Behaviour

1. Subject line contains `416292` (alone, or with trailing text used as a
   label, e.g. `416292 tone rules`).
2. The sender must match a registered account's profile email — same rule the
   existing commands use. Unknown senders are skipped and logged.
3. The email body (quoted replies and signatures stripped, as today) is
   appended to that user's Additional Instructions, timestamped and labeled:

   ```text
   [Emailed 2026-08-17 — tone rules]
   <body text>
   ```

   Existing instructions are never overwritten.
4. The assistant's own agent configuration is re-published immediately for the
   sending user only, so voice, in-app chat and Slack all pick up the new
   instructions right away (no waiting for the hourly sync).
5. The assistant replies immediately to the sender confirming what was added
   (label, character count, and that it is now active on all channels), signed
   with that user's own assistant identity. The message is then labeled
   processed and archived, so it is never applied twice.
6. Empty body, or a body over the Additional Instructions size limit, gets a
   reply explaining the problem and no change is made.

The command shows up in the help reply that Jessica sends for unrecognized
subjects, and in the shared command list.

## Technical notes

- `src/lib/command-router.ts`: add a `prompt` command category recognized by
  the literal code `416292` (matched before the verb parser, since the subject
  has no add/upd/del verb). Trailing subject text becomes the entry label.
  Add the code to `commandHelp`.
- `src/lib/command-exec.server.ts`: handle the new category — read
  `agent_settings.prompt_extra` for the user, append the labeled block, upsert
  via the service-role client, and return an `ExecResult` summary. Enforce the
  same 20k limit the Agent Studio validator uses.
- `src/lib/email-intake.server.ts`: route the parsed `prompt` command through
  the existing execute path (no attachment handling needed), then fire the
  user-scoped agent sync (`/api/public/agent-sync?user=<id>`) before replying.
  Log the outcome in `email_intake_log` as today.
- Voice/Slack parity: because the parser is shared, saying "add prompt entry"
  or code `416292` resolves to the same category, so the assistant can accept
  the same instruction verbally.
- No migration needed — `agent_settings.prompt_extra` already exists with RLS
  and grants.
