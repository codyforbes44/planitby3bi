# Email + voice command routing ("add todo", "upd wf-task", …)

Give Jessica's inbox (planit.cron@gmail.com) the ability to turn incoming
email into real items, using one shared command vocabulary that voice
conversations follow too.

## Command vocabulary (one shared table)

Verb prefixes: `add` (create), `upd` (update), `del` (delete). Aliases
accepted: `new`/`create`, `update`/`edit`, `delete`/`remove`.

| Subject | Result |
| --- | --- |
| `add todo` / `upd todo` / `del todo` | To-do item (task in the To-do area) |
| `add priority` / `upd` / `del` | Priority |
| `add task-<area>` e.g. `add mm-task`, `add wf-task`, `upd wf-task` | Task in that area (Magnolia Maids, Woody Ford, House, Business, Projects) |
| `add expense` / `upd` / `del` | Expense from the body |
| `add expense-re` | Reimbursable expense (`reimbursable = true`) |
| `add appointment` / `upd` / `del` | Appointment (date/time parsed from body) |
| `add grocery` / `upd` / `del` | Grocery item |
| `add contact` / `upd` / `del` | Contact |
| `add call` / `upd` / `del` | Call to place/log |
| `add vault` / `upd` / `del` | Private vault note from the body |
| `add document-<category>` e.g. `add document-bill`, `add document-vehicle` | Every attachment stored in Documents under that category |
| `add document-<area>` e.g. `add document-wf` | Document filed to that app area |

Area shortcodes are generated from the user's own areas: initials
(`mm`, `wf`), slug (`magnolia-maids`), or full name all match. New areas the
user creates get shortcodes automatically — no code change needed.

Anything after the command is treated as the title, so
`add wf-task: order brake pads` works in one line. Fields can also be given
in the body as `Amount: 84.20`, `Due: Friday`, `Category: utilities`,
`Notes: …`, `Private: yes`. Free-form bodies fall back to the title +
notes, with amounts and dates picked out of the text.

## Email flow

1. A cron job runs every 15 minutes and calls a new endpoint that reads
   unprocessed mail in the cron inbox.
2. The sender address must match a registered user's profile email; the item
   is created in that user's account. Unknown senders are skipped and
   recorded with a reason.
3. Subject is parsed into verb + category. Unrecognized subjects get a reply
   listing the valid commands.
4. `add` creates the item. `upd`/`del` search that category by title from the
   subject/body; a single clear match is applied, several close matches
   trigger a reply listing the numbered candidates so you can resend with the
   exact title.
5. Attachments are uploaded to document storage, summarized like any upload,
   and (for `document-*`) filed to the named category/area. Attachments on a
   non-document command (e.g. a receipt on `add expense`) are stored and
   attached to the created item.
6. Jessica replies with what was created or updated (or what went wrong), and
   the message is labeled processed and archived so it is never handled twice.
7. A "Process now" button in the Gmail side panel runs the same pass on
   demand, and an activity list shows recent processed mail with results.

## Voice parity

The same parser backs voice: if you say "add todo", "update task", "add wf
task", or "add reimbursable expense", the agent resolves it to the same
category + verb, asks only for what is missing (title, amount, date, which
area), then executes. For updates, an ambiguous title returns a ranked
candidate list the agent reads back before acting. Deletes are always
confirmed out loud first.

## Technical notes

- `src/lib/command-router.ts` — shared, dependency-free parser: verb + category
  aliases, area shortcode resolution from `task_areas`, document category
  matching against `DOC_CATEGORIES` and `document_buckets`, key/value and
  free-text field extraction, date/amount parsing.
- `src/lib/email-intake.server.ts` — Gmail read via the existing `cron` account
  in `gmail.server.ts` (`GOOGLE_MAIL_API_KEY_1`), attachment download
  (`/messages/{id}/attachments/{id}`), sender→user lookup on `profiles.email`
  (service-role client), item writes reusing existing logic, document upload +
  `summarizeDocument`, and a reply through `buildRawEmail`/`gmailFetch`.
- `src/routes/api/public/email-intake.ts` — POST handler (anon `apikey` auth,
  as used by existing cron endpoints); idempotent via a processed-message
  table and a Gmail label.
- Migration: `email_intake_log` (message id unique, sender, user_id, command,
  result, error, created_at) with RLS — owner reads own rows, admins read all,
  writes service-role only, plus GRANTs; `pg_cron` job every 15 minutes with
  `pg_net` calling the endpoint.
- `src/routes/api/public/agent-tools.ts`: add `resolve_command` (parse a spoken
  phrase into category/verb/fields + missing-field list) and `find_item`
  (ranked title match within a category, returning `needs_choice` candidates
  like the document tools already do).
- `src/routes/api/public/agent-sync.ts`: register the two new tools and extend
  the system prompt with the command vocabulary and the ask-then-execute rule.
- `src/components/gmail-panel.tsx`: "Process now" action + recent intake
  results, mobile-first.
- `docs/elevenlabs-setup.md`: document the vocabulary and the email intake.
