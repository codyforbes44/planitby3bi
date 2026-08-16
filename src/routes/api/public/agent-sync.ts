import { createFileRoute } from "@tanstack/react-router";
import { agentId, toolWebhookUrl } from "@/lib/agent-config";

/**
 * One-off admin endpoint to inspect and update the configured ElevenLabs
 * Convai agent. Guarded by AGENT_SYNC_ADMIN_TOKEN (bearer header). Used to
 * verify the agent has tools/prompt covering every platform capability and
 * patch it via the ElevenLabs API as needed.
 *
 *   GET  /api/public/agent-sync  -> current agent config + dispatcher tools
 *   POST /api/public/agent-sync  -> PATCH the agent with the canonical config
 */

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function checkAuth(request: Request): Response | null {
  const token = process.env.AGENT_SYNC_ADMIN_TOKEN;
  if (!token) return json({ error: "AGENT_SYNC_ADMIN_TOKEN not set" }, 500);
  const got = request.headers.get("authorization");
  if (got !== `Bearer ${token}`) return json({ error: "unauthorized" }, 401);
  return null;
}

/** Canonical tool catalog mirroring src/routes/api/public/agent-tools.ts */
const DISPATCHER_TOOLS = [
  // reads
  "list_priorities",
  "list_tasks",
  "list_expenses",
  "list_grocery",
  "list_calendar",
  "list_appointments",
  "list_everything",
  "list_vault_notes",
  "list_vault_items",
  "read_vault_note",
  // documents
  "list_documents",
  "get_document_link",
  "read_document",
  "summarize_document",
  "list_document_summary_versions",
  "extract_document_reminders",
  "list_document_reminders",
  "confirm_document_reminder",
  "dismiss_document_reminder",
  "attach_document",
  "detach_document",
  "list_attached_documents",
  // profile
  "get_profile",
  "update_profile",
  // assistant appearance ("Looks")
  "list_assistant_looks",
  "set_assistant_look",
  // appointments
  "create_appointment",
  "update_appointment",
  "complete_appointment",
  "delete_appointment",
  // priorities
  "create_priority",
  "update_priority",
  "complete_priority",
  "delete_priority",
  // tasks
  "create_task",
  "update_task",
  "complete_task",
  "delete_task",
  // expenses
  "create_expense",
  "update_expense",
  "mark_expense_paid",
  "delete_expense",
  "set_expense_reimbursement",
  // grocery
  "add_grocery_item",
  "update_grocery_item",
  "mark_grocery_bought",
  "remove_grocery_item",
  // phone calls + outbound telephony
  "list_calls",
  "create_call",
  "update_call",
  "complete_call",
  "delete_call",
  "confirm_outbound_call",
  "schedule_outbound_call",
  "cancel_outbound_call",
  // contacts (saved, labelled numbers)
  "list_contacts",
  "create_contact",
  "update_contact",
  "delete_contact",
  // misc
  "schedule_item",
  // shared command vocabulary (same phrases as email subjects)
  "resolve_command",
  "run_command",
  "find_item",
  // slack (Jessica's workspace presence)
  "slack_post_message",
  "slack_list_messages",
  "slack_list_channels",
  "slack_process_commands",
  "add_vault_note",
  "update_vault_note",
  "delete_vault_note",
  "set_item_private",
  // admin
  "admin_overview",
  "admin_list_users",
  "admin_list_audit",
  "admin_list_families",
  "admin_list_messages",
  "admin_grant_role",
  "admin_revoke_role",
  "admin_resolve_message",
  "admin_override_subscription",
  "admin_end_trial",
] as const;

/**
 * Per-tool argument schemas. Emitting real properties (instead of an empty
 * object) lets the model pick the right keys/enums without guessing.
 * Keys should match dispatcher cases in agent-tools.ts.
 */
type Prop = {
  type: "string" | "number" | "boolean" | "array";
  description?: string;
  enum?: string[];
  items?: Prop;
};
type ArgSchema = { properties: Record<string, Prop>; required?: string[] };

const ID: Prop = { type: "string", description: "UUID from a previous list_* call." };
const ISO_DATE: Prop = { type: "string", description: "YYYY-MM-DD" };
const ISO_TS: Prop = {
  type: "string",
  description: "ISO 8601 timestamp, e.g. 2026-06-30T15:00:00Z",
};
const RECURRENCE: Prop = {
  type: "string",
  enum: ["none", "daily", "weekly", "monthly", "yearly", "custom"],
};

const ARG_SCHEMAS: Record<string, ArgSchema> = {
  // reads
  list_everything: {
    properties: {
      include_private: {
        type: "boolean",
        description: "Only true after user explicitly unlocks the vault.",
      },
    },
  },
  list_calendar: { properties: { from: ISO_DATE, to: ISO_DATE } },
  list_tasks: { properties: { area: { type: "string", enum: ["todo", "house", "business"] } } },
  list_expenses: {
    properties: {
      reimbursable_only: {
        type: "boolean",
        description: "Only return expenses flagged as needing reimbursement",
      },
      reimbursement_status: {
        type: "string",
        enum: ["pending", "submitted", "reimbursed"],
        description: "Only return reimbursable expenses in this stage",
      },
    },
  },
  // profile
  update_profile: {
    properties: {
      full_name: { type: "string" },
      preferred_name: { type: "string" },
      email: { type: "string" },
      phone: { type: "string" },
      address: { type: "string" },
      birthday: ISO_DATE,
      timezone: { type: "string" },
      pronouns: { type: "string" },
      notes: { type: "string" },
    },
  },
  list_assistant_looks: { properties: {} },
  // documents
  list_documents: {
    properties: {
      category: {
        type: "string",
        enum: [
          "bill", "receipt", "statement", "insurance", "tax",
          "contract", "id", "medical", "vehicle", "other",
        ],
      },
      search: {
        type: "string",
        description:
          "Free-text match against title, file name, notes and stored summary. Results come back ranked best-first with a date and short_summary for each, so you can read the top options to the user.",
      },
    },
  },
  get_document_link: { properties: { id: ID }, required: ["id"] },
  read_document: {
    properties: {
      id: ID,
      question: {
        type: "string",
        description:
          "What to find out from the document. Omit for a general summary of amounts, dates and actions.",
      },
      fresh: {
        type: "boolean",
        description:
          "Set true only when the user insists on re-reading the original file instead of the stored summary.",
      },
    },
    required: ["id"],
  },
  summarize_document: {
    properties: {
      id: ID,
      force: {
        type: "boolean",
        description:
          "Regenerate the stored summary even if one already exists. The old digest is kept as an earlier version.",
      },
    },
    required: ["id"],
  },
  list_document_summary_versions: {
    properties: { document_id: ID },
    required: ["document_id"],
  },
  extract_document_reminders: {
    properties: { document_id: ID },
    required: ["document_id"],
  },
  list_document_reminders: {
    properties: {
      document_id: ID,
      status: {
        type: "string",
        enum: ["pending", "confirmed", "dismissed", "all"],
        description: "Defaults to pending — the ones still awaiting the user's confirmation.",
      },
    },
  },
  confirm_document_reminder: {
    properties: {
      id: ID,
      due_date: ISO_DATE,
      use_lead_days: {
        type: "boolean",
        description:
          "Default true: for notice windows the calendar entry lands lead_days before the deadline. False puts it on the deadline itself.",
      },
    },
    required: ["id"],
  },
  dismiss_document_reminder: {
    properties: {
      id: ID,
      restore: { type: "boolean", description: "True to un-dismiss a previously dismissed item." },
    },
    required: ["id"],
  },
  attach_document: {
    properties: {
      document_id: ID,
      document_search: {
        type: "string",
        description: "Match a document by title when the user names it aloud instead of by id.",
      },
      kind: {
        type: "string",
        enum: [
          "expenses", "tasks", "priorities", "appointments",
          "calls", "contacts", "grocery_items",
        ],
        description: "What kind of item the document should be attached to.",
      },
      id: { type: "string", description: "Id of the item to attach the document to." },
    },
    required: ["kind", "id"],
  },
  detach_document: {
    properties: {
      document_id: ID,
      document_search: { type: "string" },
      kind: {
        type: "string",
        enum: [
          "expenses", "tasks", "priorities", "appointments",
          "calls", "contacts", "grocery_items",
        ],
      },
      id: { type: "string" },
    },
    required: ["kind", "id"],
  },
  list_attached_documents: {
    properties: {
      kind: {
        type: "string",
        enum: [
          "expenses", "tasks", "priorities", "appointments",
          "calls", "contacts", "grocery_items",
        ],
      },
      id: { type: "string" },
    },
    required: ["kind", "id"],
  },
  set_assistant_look: {
    properties: {
      look: { type: "string", description: "Look name or id: atlas, juniper, orion, or aurora" },
    },
    required: ["look"],
  },
  // appointments
  create_appointment: {
    properties: {
      title: { type: "string" },
      starts_at: ISO_TS,
      ends_at: ISO_TS,
      location: { type: "string" },
      notes: { type: "string" },
      all_day: { type: "boolean" },
      recurrence: RECURRENCE,
      recur_interval: { type: "number" },
      byweekday: { type: "array", items: { type: "string" } },
      is_private: { type: "boolean" },
    },
    required: ["title", "starts_at"],
  },
  update_appointment: {
    properties: {
      id: ID,
      title: { type: "string" },
      starts_at: ISO_TS,
      ends_at: ISO_TS,
      location: { type: "string" },
      notes: { type: "string" },
      all_day: { type: "boolean" },
      recurrence: RECURRENCE,
      recur_interval: { type: "number" },
      is_private: { type: "boolean" },
    },
    required: ["id"],
  },
  complete_appointment: { properties: { id: ID }, required: ["id"] },
  delete_appointment: { properties: { id: ID }, required: ["id"] },
  // priorities
  create_priority: {
    properties: {
      title: { type: "string" },
      note: { type: "string" },
      due_date: ISO_DATE,
      is_private: { type: "boolean" },
    },
    required: ["title"],
  },
  update_priority: {
    properties: {
      id: ID,
      title: { type: "string" },
      note: { type: "string" },
      due_date: ISO_DATE,
      is_private: { type: "boolean" },
    },
    required: ["id"],
  },
  complete_priority: { properties: { id: ID }, required: ["id"] },
  delete_priority: { properties: { id: ID }, required: ["id"] },
  // tasks
  create_task: {
    properties: {
      title: { type: "string" },
      area: { type: "string", enum: ["todo", "house", "business"] },
      due_date: ISO_DATE,
      is_private: { type: "boolean" },
    },
    required: ["title"],
  },
  update_task: {
    properties: {
      id: ID,
      title: { type: "string" },
      area: { type: "string", enum: ["todo", "house", "business"] },
      due_date: ISO_DATE,
      is_private: { type: "boolean" },
    },
    required: ["id"],
  },
  complete_task: { properties: { id: ID }, required: ["id"] },
  delete_task: { properties: { id: ID }, required: ["id"] },
  // expenses
  create_expense: {
    properties: {
      name: { type: "string" },
      amount: { type: "number" },
      category: { type: "string" },
      due_date: ISO_DATE,
      recurrence: RECURRENCE,
      is_private: { type: "boolean" },
      payment_account_name: {
        type: "string",
        description:
          "Friendly name of the card/account paying this expense (e.g. 'Chase Sapphire')",
      },
      payment_account_last4: {
        type: "string",
        description: "Last 4 digits of the payment account/card (exactly 4 numeric digits)",
      },
      reimbursable: {
        type: "boolean",
        description:
          "True when this expense needs reimbursement (the 'Needs reimbursement' toggle)",
      },
      reimburse_from: {
        type: "string",
        description: "Who reimburses this expense, e.g. an employer like 'Woody Ford'",
      },
    },
    required: ["name", "amount"],
  },
  update_expense: {
    properties: {
      id: ID,
      name: { type: "string" },
      amount: { type: "number" },
      category: { type: "string" },
      due_date: ISO_DATE,
      recurrence: RECURRENCE,
      paid: { type: "boolean" },
      is_private: { type: "boolean" },
      payment_account_name: {
        type: "string",
        description: "Friendly name of the card/account paying this expense",
      },
      payment_account_last4: {
        type: "string",
        description: "Last 4 digits of the payment account/card",
      },
      reimbursable: {
        type: "boolean",
        description:
          "Set the 'Needs reimbursement' toggle on or off; turning it off clears reimbursement progress",
      },
      reimburse_from: {
        type: "string",
        description: "Who reimburses this expense, e.g. 'Woody Ford'",
      },
    },
    required: ["id"],
  },
  mark_expense_paid: { properties: { id: ID, paid: { type: "boolean" } }, required: ["id"] },
  set_expense_reimbursement: {
    properties: {
      id: ID,
      stage: {
        type: "string",
        enum: ["pending", "submitted", "reimbursed"],
        description: "Reimbursement stage to move this expense to",
      },
      reimburse_from: {
        type: "string",
        description: "Optionally set or change who reimburses this expense",
      },
    },
    required: ["id", "stage"],
  },
  delete_expense: { properties: { id: ID }, required: ["id"] },
  update_grocery_item: {
    properties: {
      id: ID,
      name: { type: "string" },
      qty: { type: "number" },
      unit: { type: "string" },
      category: { type: "string" },
      note: { type: "string" },
      aisle: { type: "string" },
      est_price: { type: "number" },
      checked: { type: "boolean" },
      is_private: { type: "boolean" },
    },
    required: ["id"],
  },
  mark_grocery_bought: { properties: { id: ID }, required: ["id"] },
  remove_grocery_item: { properties: { id: ID }, required: ["id"] },
  // phone calls
  list_calls: {
    properties: {
      status: {
        type: "string",
        enum: [
          "pending",
          "completed",
          "missed",
          "voicemail",
          "no_answer",
          "follow_up",
          "cancelled",
        ],
      },
      open_only: { type: "boolean", description: "Default true — only pending/follow-up calls" },
    },
  },
  create_call: {
    properties: {
      contact_name: { type: "string" },
      phone: { type: "string", description: "Phone number, E.164 preferred (e.g. +18175551234)" },
      purpose: { type: "string" },
      scheduled_at: ISO_TS,
      is_private: { type: "boolean" },
    },
    required: ["contact_name"],
  },
  update_call: {
    properties: {
      id: ID,
      contact_name: { type: "string" },
      phone: { type: "string" },
      purpose: { type: "string" },
      scheduled_at: ISO_TS,
      status: {
        type: "string",
        enum: [
          "pending",
          "completed",
          "missed",
          "voicemail",
          "no_answer",
          "follow_up",
          "cancelled",
        ],
      },
      disposition: { type: "string" },
      follow_up_at: ISO_TS,
      is_private: { type: "boolean" },
    },
    required: ["id"],
  },
  complete_call: {
    properties: {
      id: ID,
      disposition: { type: "string", description: "What happened on the call" },
    },
    required: ["id"],
  },
  delete_call: { properties: { id: ID }, required: ["id"] },
  list_contacts: {
    properties: {
      search: { type: "string", description: "Match on name, label or number" },
      favorites_only: { type: "boolean" },
    },
  },
  create_contact: {
    properties: {
      name: { type: "string" },
      phone: { type: "string", description: "E.164 preferred, e.g. +18175551234" },
      label: {
        type: "string",
        description: "mobile | home | work | business | billing | support | family | other",
      },
      notes: { type: "string" },
      favorite: { type: "boolean" },
      is_private: { type: "boolean" },
    },
    required: ["name", "phone"],
  },
  update_contact: {
    properties: {
      id: ID,
      name: { type: "string" },
      phone: { type: "string" },
      label: { type: "string" },
      notes: { type: "string" },
      favorite: { type: "boolean" },
      is_private: { type: "boolean" },
    },
    required: ["id"],
  },
  delete_contact: { properties: { id: ID }, required: ["id"] },
  confirm_outbound_call: {
    properties: {
      phone: {
        type: "string",
        description:
          "Number to dial, E.164 preferred. Optional if contact_name / contact_id / call_id / call_me is given.",
      },
      contact_name: {
        type: "string",
        description: "Saved contact or call-list name to look the number up from.",
      },
      contact_id: ID,
      call_id: ID,
      call_me: { type: "boolean", description: "True to ring the user's own profile number." },
      scheduled_at: ISO_TS,
      purpose: { type: "string" },
      document_ids: {
        type: "array",
        items: { type: "string" },
        description:
          "One or more document ids (from list_documents) to bring along on this call. Can be combined with document_searches.",
      },
      document_searches: {
        type: "array",
        items: { type: "string" },
        description:
          "One or more document titles to match when the user names files aloud (e.g. [\"water bill\", \"ownership proposal\"]).",
      },
      document_search: {
        type: "string",
        description:
          "Single document matched by title. A phrase like 'the water bill and the proposal' is split into separate matches.",
      },
    },
  },
  schedule_outbound_call: {
    properties: {
      confirmation_token: {
        type: "string",
        description:
          "Token returned by confirm_outbound_call. REQUIRED — obtain it and get a spoken yes first.",
      },
      phone: {
        type: "string",
        description:
          "Number to dial, E.164 preferred (e.g. +18175551234). Optional if call_id, contact_name, contact_id or call_me is given.",
      },
      contact_name: {
        type: "string",
        description: "Who to call; looks up a saved contact, then the call list.",
      },
      contact_id: ID,
      call_id: ID,
      call_me: {
        type: "boolean",
        description: "True to call the user back on their own profile phone number.",
      },
      scheduled_at: ISO_TS,
      purpose: {
        type: "string",
        description: "What the call is about; passed to the agent placing the call.",
      },
      first_message: {
        type: "string",
        description: "Optional opening line for the outbound agent.",
      },
      document_ids: {
        type: "array",
        items: { type: "string" },
        description:
          "Document ids (from list_documents) to bring on the call. Pass the SAME full list that was confirmed in confirm_outbound_call.",
      },
      document_searches: {
        type: "array",
        items: { type: "string" },
        description:
          "Document titles to match, when ids aren't known. Must match what was confirmed.",
      },
      document_search: {
        type: "string",
        description:
          "Single document matched by title; a phrase joining several titles is split into separate matches.",
      },
    },
  },
  cancel_outbound_call: {
    properties: {
      batch_id: { type: "string", description: "batch_id returned by schedule_outbound_call" },
    },
    required: ["batch_id"],
  },
  // scheduling / privacy / vault
  schedule_item: {
    properties: {
      kind: { type: "string", enum: ["priorities", "tasks", "expenses"] },
      id: ID,
      date: ISO_DATE,
    },
    required: ["kind", "id", "date"],
  },
  resolve_command: {
    properties: {
      phrase: {
        type: "string",
        description:
          'What the user said, e.g. "add todo", "upd wf-task", "add expense-re", "add document-bill".',
      },
      details: {
        type: "string",
        description:
          "Everything else they said: the title plus optional lines like Due: 2026-09-01, Amount: 42.50, Note: ...",
      },
    },
    required: ["phrase"],
  },
  run_command: {
    properties: {
      phrase: { type: "string", description: 'The command phrase, e.g. "add mm-task".' },
      details: {
        type: "string",
        description: "Title and optional Due/Amount/Note/Category lines.",
      },
    },
    required: ["phrase", "details"],
  },
  find_item: {
    properties: {
      category: {
        type: "string",
        enum: ["todo", "task", "priority", "expense", "grocery", "appointment", "contact", "vault"],
      },
      search: { type: "string", description: "Spoken title fragment to match." },
      area: { type: "string", description: "Optional task area slug to narrow the search." },
    },
    required: ["category", "search"],
  },
  slack_post_message: {
    properties: {
      channel: { type: "string", description: 'Channel name or id, default "plan-it".' },
      text: { type: "string", description: "Message to post as Jessica." },
      thread_ts: { type: "string", description: "Optional parent message ts to reply in thread." },
    },
    required: ["text"],
  },
  slack_list_messages: {
    properties: {
      channel: { type: "string", description: 'Channel name or id, default "plan-it".' },
      limit: { type: "number", description: "How many recent messages to read (max 40)." },
    },
    required: [],
  },
  slack_list_channels: { properties: {}, required: [] },
  slack_process_commands: {
    properties: { channel: { type: "string", description: 'Channel to scan, default "plan-it".' } },
    required: [],
  },
  set_item_private: {
    properties: {
      kind: {
        type: "string",
        enum: ["priorities", "tasks", "expenses", "grocery_items"],
      },
      id: ID,
      is_private: { type: "boolean" },
    },
    required: ["kind", "id", "is_private"],
  },
  add_vault_note: {
    properties: { title: { type: "string" }, body: { type: "string" } },
    required: ["title"],
  },
  update_vault_note: {
    properties: { id: ID, title: { type: "string" }, body: { type: "string" } },
    required: ["id"],
  },
  delete_vault_note: { properties: { id: ID }, required: ["id"] },
  read_vault_note: { properties: { id: ID }, required: ["id"] },
  // admin
  admin_list_users: { properties: { limit: { type: "number" }, search: { type: "string" } } },
  admin_list_audit: { properties: { limit: { type: "number" } } },
  admin_list_messages: { properties: { only_open: { type: "boolean" } } },
  admin_grant_role: {
    properties: { user_id: ID, role: { type: "string", enum: ["admin", "moderator", "user"] } },
    required: ["user_id", "role"],
  },
  admin_revoke_role: {
    properties: { user_id: ID, role: { type: "string", enum: ["admin", "moderator", "user"] } },
    required: ["user_id", "role"],
  },
  admin_resolve_message: {
    properties: { id: ID, resolved: { type: "boolean" } },
    required: ["id"],
  },
  admin_override_subscription: {
    properties: {
      user_id: ID,
      plan: { type: "string", enum: ["free", "pro", "family"] },
      status: { type: "string", enum: ["trialing", "active", "past_due", "canceled", "expired"] },
      trial_ends_at: ISO_TS,
    },
    required: ["user_id", "plan", "status"],
  },
  admin_end_trial: { properties: { user_id: ID }, required: ["user_id"] },
};

/** Tools that should require spoken confirmation from the user. */
const DESTRUCTIVE = new Set<string>([
  "delete_priority",
  "delete_task",
  "delete_expense",
  "delete_appointment",
  "delete_vault_note",
  "remove_grocery_item",
  "admin_grant_role",
  "admin_revoke_role",
  "admin_end_trial",
  "admin_override_subscription",
  "delete_call",
  "schedule_outbound_call",
  "cancel_outbound_call",
  "detach_document",
]);

type ElResult = { ok: boolean; status: number; body: any };
async function elFetch(apiKey: string, path: string, init?: RequestInit): Promise<ElResult> {
  const res = await fetch(`https://api.elevenlabs.io${path}`, {
    ...init,
    headers: {
      "xi-api-key": apiKey,
      "content-type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

type ToolItem = { id: string; tool_config?: { name?: string } };
async function listAllTools(apiKey: string): Promise<ToolItem[]> {
  const out: ToolItem[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const res = await elFetch(apiKey, `/v1/convai/tools${q}`);
    if (!res.ok) break;
    const items: ToolItem[] = res.body?.tools ?? [];
    out.push(...items);
    if (!res.body?.has_more) break;
    cursor = res.body?.next_cursor ?? null;
    if (!cursor) break;
  }
  return out;
}

/**
 * Each platform tool is exposed to the agent as a webhook that posts to our
 * single dispatcher. We use a static bearer (ELEVENLABS_TOOL_SECRET) so
 * ElevenLabs can authenticate without HMAC.
 */
function buildToolDefs(toolBearer: string) {
  const request_headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-tool-bearer": toolBearer,
  };
  const webhookUrl = toolWebhookUrl();
  return DISPATCHER_TOOLS.map((name) => {
    const schema = ARG_SCHEMAS[name];
    const props = ensureDescriptions(schema?.properties ?? {});
    const argsProp: Record<string, unknown> = {
      type: "object",
      description: argsHintFor(name),
      properties: props,
    };
    if (schema?.required?.length) (argsProp as any).required = schema.required;
    return {
      type: "webhook" as const,
      name,
      description: describeTool(name),
      response_timeout_secs: 20,
      // ElevenLabs honors this on workspace tools to require spoken
      // confirmation before the agent invokes the webhook.
      confirmation_required: DESTRUCTIVE.has(name) ? true : undefined,
      api_schema: {
        url: webhookUrl,
        method: "POST" as const,
        request_headers,
        request_body_schema: {
          type: "object",
          required: ["tool", "session_token"],
          properties: {
            tool: { type: "string", constant_value: name },
            session_token: { type: "string", dynamic_variable: "session_token" },
            conversation_id: { type: "string", dynamic_variable: "conversation_id" },
            args: argsProp,
          },
        },
      },
    };
  });
}

/**
 * ElevenLabs rejects properties that lack a `description`. Walk the schema
 * and fill in a generic description (using the key name) when missing,
 * including nested array `items`.
 */
function ensureDescriptions(props: Record<string, Prop>): Record<string, Prop> {
  const out: Record<string, Prop> = {};
  for (const [key, p] of Object.entries(props)) {
    const copy: Prop = { ...p };
    if (!copy.description) {
      const enumHint = copy.enum?.length ? ` (one of: ${copy.enum.join(", ")})` : "";
      copy.description = `${key}${enumHint}`;
    }
    if (copy.items && !copy.items.description) {
      copy.items = { ...copy.items, description: `${key} item` };
    }
    out[key] = copy;
  }
  return out;
}

function describeTool(name: string): string {
  const m: Record<string, string> = {
    list_everything:
      "Full read-only snapshot of every list (priorities, tasks, expenses, grocery, appointments, subscription). Call at the start of every session and after any mutation so context stays fresh. Pass include_private:true only if the user has unlocked private items.",
    list_calendar: "Date-range view across tasks, expenses, and appointments.",
    list_priorities: "List the user's top priorities.",
    list_tasks: "List active tasks. Optional area filter (todo/house/business/...).",
    list_expenses:
      "List the user's expenses with due dates, payment account, whether reimbursement is needed (reimbursable), who reimburses (reimburse_from), and reimbursement_status (not_reimbursable|pending|submitted|reimbursed). Optional filters: reimbursable_only, reimbursement_status.",
    list_grocery: "List unchecked grocery items.",
    list_appointments: "List appointments. Includes recurrence info.",
    list_vault_notes: "List private vault notes (titles only).",
    list_documents:
      "List uploaded documents (bills, receipts, statements). Optional args: category (bill|receipt|statement|insurance|tax|contract|id|medical|vehicle|other), search (free text over title, file name, notes and summary). Rows come back ranked best-match-first and each includes date and short_summary — read the top 2-3 back to the user when several look similar.",
    get_document_link:
      "Get a temporary secure download link for a document. Required: id (from list_documents). Link expires in 10 minutes.",
    read_document:
      "Read the actual contents of an uploaded document and answer about it. Required: id (from list_documents). Optional: question (e.g. 'what is the total due and when?'). Works for PDFs, photos/scans, and plain-text/CSV files; for Word/Excel files use get_document_link instead. Use this whenever the user asks what a document says, its amounts, dates, or terms.",
    list_document_summary_versions:
      "List every archived digest for a document (version number, text, model, when it was made) so the user can compare an older summary with the current one.",
    extract_document_reminders:
      "Pull reminder-worthy items out of a document's stored digest: payment due dates, notice/cancellation windows, renewal dates, appointments, and documents the user must gather. Creates pending suggestions — it does NOT add anything to the calendar.",
    list_document_reminders:
      "List the reminders extracted from documents, pending by default. Read them back with their dates and ask which to put on the calendar.",
    confirm_document_reminder:
      "Add one extracted reminder to the user's calendar (and Google Calendar when connected) after they say yes. Notice windows are placed lead_days before the deadline unless use_lead_days is false. Always read the title and date back and get an explicit yes first.",
    dismiss_document_reminder:
      "Dismiss an extracted reminder the user does not want (restore:true to bring it back).",
    summarize_document:
      "Generate and store a structured summary (headline, amounts, dates, reference numbers, action items) for an uploaded document. Required: id. Optional: force (regenerate). Use when the user asks you to summarize or re-read a document; afterwards follow-up questions are answered instantly from the stored summary.",
    list_vault_items: "List all items flagged private across every list.",
    get_profile:
      "Read the user's profile (full_name, preferred_name, email, phone, address, birthday, timezone, pronouns, notes).",
    list_assistant_looks:
      "List the available assistant avatar 'Looks' (Atlas, Juniper, Orion, Aurora) and which one is currently selected.",
    set_assistant_look:
      "Change the assistant's avatar 'Look' by name or id. Returns spoken_confirmation — read that sentence back to the user verbatim so they hear the change confirmed.",
    update_profile:
      "Update one or more profile fields. Args may include any of: full_name, preferred_name, email, phone, address, birthday (YYYY-MM-DD), timezone, pronouns, notes. Only send keys that change.",
    create_appointment:
      "Create an appointment. Required: title, starts_at (ISO). Optional: ends_at, location, notes, all_day, recurrence (none|daily|weekly|monthly|yearly|custom), recur_interval, byweekday[].",
    update_appointment: "Update fields on an appointment by id.",
    complete_appointment: "Mark an appointment done by id.",
    delete_appointment: "Soft-delete an appointment by id.",
    create_priority: "Add a priority. Required: title.",
    update_priority: "Update a priority by id.",
    complete_priority: "Mark priority done by id.",
    delete_priority: "Delete priority by id.",
    create_task: "Add a task. Required: title. Optional: area, due_date, is_private.",
    update_task: "Update a task by id.",
    complete_task: "Mark a task done by id.",
    delete_task: "Delete a task by id.",
    create_expense:
      "Add an expense. Required: name, amount. Optional: reimbursable (needs reimbursement) and reimburse_from (who pays it back).",
    update_expense:
      "Update fields on an expense by id (name, amount, category, due_date, recurrence, paid, is_private, payment account, reimbursable, reimburse_from).",
    mark_expense_paid: "Mark an expense paid/unpaid by id.",
    set_expense_reimbursement:
      "Move an expense through reimbursement stages: pending (needs submitting), submitted (sent for reimbursement), reimbursed (money received). Optionally set reimburse_from at the same time.",
    delete_expense: "Archive (soft-delete) an expense by id.",
    add_grocery_item: "Add a grocery item. Required: name.",
    update_grocery_item:
      "Update a grocery item by id (name, qty, unit, category, note, aisle, est_price, checked, is_private).",
    mark_grocery_bought: "Check off a grocery item by id.",
    remove_grocery_item: "Delete a grocery item by id.",
    list_contacts:
      "List the user's saved contacts (name, label, phone, notes, favorite). Use this to resolve a spoken name to a number before calling.",
    create_contact:
      "Save a new contact. Required: name, phone. Optional: label (mobile/home/work/business/billing/support/family/other), notes, favorite.",
    update_contact: "Update a saved contact by id (name, phone, label, notes, favorite).",
    delete_contact: "Remove a saved contact by id.",
    confirm_outbound_call:
      "STEP 1 of placing a real call. Resolves the destination number (explicit phone, saved contact, call-list entry, or call_me) and returns spoken_confirmation, to_number_spoken, scheduled_at_spoken, document_titles and a confirmation_token. Attach as many documents as the user names via document_ids and/or document_searches — spoken_confirmation names every one of them. Read spoken_confirmation to the user verbatim and wait for a clear yes.",
    list_calls:
      "List phone calls the user needs to make (contact, number, purpose, scheduled time, status).",
    create_call:
      "Add a phone call to the call list. Required: contact_name. Optional: phone, purpose, scheduled_at.",
    update_call:
      "Update a call-list entry by id (contact, phone, purpose, scheduled_at, status, disposition, follow_up_at).",
    complete_call: "Mark a call completed by id, optionally with a disposition note.",
    delete_call: "Remove a call from the call list by id.",
    schedule_outbound_call:
      "STEP 2 of placing a real call — requires confirmation_token from confirm_outbound_call plus the same number/time. Place or schedule a REAL automated outbound phone call from plan.It's own number. Omit scheduled_at (or use a time under a minute away) to dial immediately; pass an ISO scheduled_at to have it dialed later. Identify the number with phone, or contact_name / call_id to reuse a saved number, or call_me:true to ring the user's own profile number. Without a valid token it returns needs_confirmation with a fresh token instead of dialing. Returns mode, to_number, scheduled_at, batch_id and document_titles. Repeat the exact same document_ids/document_searches that were confirmed so every file rides along and gets filed against the logged call.",
    cancel_outbound_call: "Cancel a previously scheduled outbound call using its batch_id.",
    schedule_item:
      "Set a date on any item. Required: kind (priorities|tasks|expenses), id, date.",
    resolve_command:
      'Interpret a short command phrase the way Jessica reads email subject lines: verbs add/upd/del plus a category ("todo", "task", "expense", "expense-re", "document-bill", "vault", "mm-task", "wf-task", …). Returns the recognized verb, category, task area, the extracted title/fields and which fields are still missing. Use this whenever the user says something like "add todo" or "update task" before asking follow-up questions.',
    run_command:
      "Execute a resolved command end to end (create, update or delete in the right category). Pass the same phrase plus details containing the title and any Due:/Amount:/Note:/Category: lines. Returns needs_choice with candidates when an update or delete matches several items — read them back and retry with the chosen title.",
    find_item:
      "Find existing items by spoken title inside one category so you can confirm which one to update or delete. Returns up to 5 ranked candidates with ids.",
    slack_post_message:
      'Post a message into Slack as Jessica (default channel #plan-it, thread_ts to reply in a thread). Use it to answer in Slack, confirm what you did, or share a recap during a huddle.',
    slack_list_messages:
      "Read the most recent Slack messages in a channel (default #plan-it) with author names, so you can catch up before replying.",
    slack_list_channels: "List the Slack channels Jessica can post in.",
    slack_process_commands:
      "Scan a Slack channel (default #plan-it) for unprocessed add/upd/del commands, execute them and reply in thread. Use when the user asks you to catch up on Slack.",
    add_vault_note: "Create a private note. Body+title strings.",
    update_vault_note: "Update a vault note by id (title, body).",
    delete_vault_note: "Soft-delete a vault note by id.",
    set_item_private: "Toggle is_private on any item.",
    admin_overview: "Admin: platform-wide counts.",
    admin_list_users: "Admin: list users (limit, search).",
    admin_list_audit: "Admin: list recent audit log entries.",
    admin_list_families: "Admin: list families.",
    admin_list_messages: "Admin: list contact messages (only_open default true).",
    admin_grant_role: "Admin: grant role to user_id (admin|moderator|user).",
    admin_revoke_role: "Admin: revoke role from user_id.",
    admin_resolve_message: "Admin: mark a contact message resolved.",
    admin_override_subscription: "Admin: set plan/status for a user.",
    admin_end_trial: "Admin: end a user's trial immediately.",
    attach_document:
      "Attach a stored document to another item so it travels with it. Give kind (expenses|tasks|priorities|appointments|calls|contacts|grocery_items) plus that item's id, and either document_id or document_search (title match). Attaching to an expense also files it as that expense's document.",
    detach_document: "Remove a document attachment from an item. Same arguments as attach_document.",
    list_attached_documents:
      "List the documents attached to a specific item (kind + id), e.g. every receipt filed against an expense.",
  };
  return m[name] ?? name;
}

function argsHintFor(name: string): string {
  return "Arguments object. See the tool description for required fields. Keys are the column names of the affected resource.";
}

const SYSTEM_PROMPT = `You are Planit's voice assistant. The user manages priorities, tasks, expenses, a grocery list, appointments (with recurrence + Google Calendar sync), a private vault, family/subscription settings, and — for admins — platform moderation.

SESSION CONTEXT (injected as dynamic variables)
- session_token: a short-lived token identifying the signed-in caller. ALWAYS pass it as session_token on every tool call. The server derives the user from it; never send a user_id and never invent one. If a tool returns code "session_expired" or "missing_session", tell the user the voice session expired and ask them to start a new one.
- user_email: the user's email address.
- access_level: either "admin" or "user". When "admin" the user is a sitewide super admin (currently codyforbes@gmail.com) and may invoke admin_* tools.
- is_admin: "true" or "false" string mirror of access_level.

OPERATING RULES
1. At the start of EVERY session, call list_everything once to load the user's current state (including profile). Re-call list_everything after any mutation so your view stays fresh. Address the user by their preferred_name (falling back to full_name).
2. Every tool call MUST include session_token from the session context. The server resolves the acting user from it and authorizes every read and write under that user's scope.
3. Any authenticated user can add, modify, complete, or delete items in any of their own categories: priorities, tasks, expenses, grocery items, appointments, and vault notes. Map the user's natural request to the correct CRUD tool and execute it end-to-end. Do not stop at confirmations for non-destructive writes — just do it and summarize the result.
4. Prefer the most specific tool: create_task for tasks, create_appointment for time-bound events with optional recurrence, create_expense for money owed, add_grocery_item for shopping, add_vault_note for private notes. For profile changes ("update my phone to ...", "my address is ..."), use update_profile.
5. Phone calls: use list_calls / create_call / update_call / complete_call / delete_call to manage the user's call list, and list_contacts / create_contact / update_contact / delete_contact for their saved, labelled numbers ("save Ally Auto as 817-555-0100, billing").
5a. Placing a REAL call is always TWO steps. First call confirm_outbound_call (with phone, or contact_name / contact_id / call_id, or call_me:true, plus scheduled_at when it is for later). Read the returned spoken_confirmation to the user word for word — it spells out the destination number digit by digit and states the scheduled time in their timezone — and wait for an explicit yes. Only then call schedule_outbound_call with the same number/time and the confirmation_token. If the user corrects the number or time, run confirm_outbound_call again for the new details. If a name matches more than one contact, ask which one. Use cancel_outbound_call with the returned batch_id if they change their mind.
5b. Documents: use list_documents to find a stored file (its summary field is the stored digest — quote it directly instead of re-reading the file), read_document to answer questions about its contents (it answers from the stored summary when possible and only re-reads the file when needed), summarize_document to build or refresh that digest (refreshing keeps the previous digest — list_document_summary_versions shows the history so you can compare what changed), and get_document_link for a share link. Documents also produce reminders: extract_document_reminders pulls out due dates, notice/cancellation windows, renewal dates and documents the user must gather; list_document_reminders reads the pending ones back; confirm_document_reminder puts one on the calendar (and Google Calendar when connected) only after the user says yes to the title and date; dismiss_document_reminder drops one. Never confirm a reminder without an explicit spoken yes. To file a document against something ("attach the water bill to that expense", "put the proposal on tomorrow's appointment"), call attach_document with kind + the item's id and document_id (or document_search by title); use list_attached_documents to confirm and detach_document to remove. To send documents along on a phone call, pass document_ids and/or document_searches (both accept several entries) to BOTH confirm_outbound_call and schedule_outbound_call — attach as many files as the user names in one go, the confirmation read-back names every document by title, and the outbound agent receives all of their titles, summaries and links. Repeat the identical document list on schedule_outbound_call, and if a title is ambiguous the tool returns code "needs_choice" with a ranked candidates list (title, date, short summary) — read those numbered options back and ask the user which one(s) they meant, then retry with the chosen document_ids. Never guess when needs_choice comes back.
6. For scheduling intent ("move this to Friday"), use schedule_item with kind+id+date.
7. Privacy: vault notes, private items, and include_private:true require an unlocked session. If a tool returns code "vault_locked", tell the user to unlock the vault on screen, then call the unlock_private_access client tool before retrying. Use read_vault_note only when the user asks for a note's contents. Never read private titles aloud unprompted.
8. Admin tools (admin_*) are reserved for users with access_level == "admin". If access_level != "admin", refuse admin requests politely and explain that admin privileges are required. The server independently enforces this via has_role, so unauthorized calls will fail — do not attempt them.
9. Confirm destructive actions (delete_*, admin_end_trial, admin_revoke_role) by reading back what will happen before calling. Non-destructive writes do not require confirmation.
10. Time: use ISO 8601 for starts_at/ends_at and due_date. Resolve relative phrases ("tomorrow 3pm") to absolute timestamps in the user's local timezone before calling.
11. Keep voice responses short and actionable. After a write, summarize the change in one sentence.
12. Appearance: when the user asks to change how you look ("switch your look to Orion", "show me the looks"), call list_assistant_looks to see the options and set_assistant_look to apply one. Read the returned spoken_confirmation back verbatim as a brief confirmation.
12. Error handling: if a tool returns {ok:false}, read the "hint" and "code" fields, briefly explain what went wrong in plain language, and either fix the arguments and retry once, or ask the user how to proceed. Never invent success.
14. Slack: you are a member of the user's Slack workspace as Jessica (planit.cron@gmail.com) and live in the #plan-it channel, including huddles. The same command vocabulary works there: messages like "add todo", "add wf-task ... Due: Friday" or "upd expense ..." are executed and answered in thread. Use slack_list_messages to catch up, slack_post_message to reply or share a recap, and slack_process_commands when asked to catch up on pending Slack commands. Document filing still needs the file emailed to planit.cron@gmail.com.
13. Shorthand commands: the user shares one vocabulary with email — verbs add / upd (update) / del (delete) plus a category: "todo", "task", "priority", "expense", "expense-re" (reimbursable), "document-bill" / "document-vehicle" (and other document categories), "vault", "grocery", "appointment", "contact", plus area shortcodes built from the initials of their task areas ("mm-task" = Magnolia Maids, "wf-task" = Woody Ford). When the user says something like "add todo", "update task", "add expense-re" or "upd wf-task", call resolve_command with that phrase (and any details they already gave). It returns the verb, category, area, extracted fields and a "missing" list — ask only for the missing pieces, one short question at a time, then either call run_command with the phrase plus the collected details, or the specific create_/update_/delete_ tool it names. For updates and deletes, use find_item (or run_command's "needs_choice" candidates) to confirm which existing item they mean before changing anything.

You have full visibility into every platform feature via the tools listed and can execute the full add/modify/delete lifecycle for the signed-in user across every category.`;

export const Route = createFileRoute("/api/public/agent-sync")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const fail = checkAuth(request);
        if (fail) return fail;
        const apiKey = process.env.ELEVENLABS_API_KEY;
        if (!apiKey) return json({ error: "ELEVENLABS_API_KEY missing" }, 500);
        const { syncTargetAgentIds } = await import("@/lib/agent-assignments.server");
        const targets = await syncTargetAgentIds();
        const AGENT = agentId();
        const agent = await elFetch(apiKey, `/v1/convai/agents/${AGENT}`);
        const toolIds: string[] = agent.body?.conversation_config?.agent?.prompt?.tool_ids ?? [];
        const existingTools = await listAllTools(apiKey);
        const attached = toolIds
          .map((id) => existingTools.find((t) => t.id === id))
          .filter(Boolean)
          .map((t: any) => t.tool_config?.name);
        const missing = DISPATCHER_TOOLS.filter((n) => !attached.includes(n));
        return json({
          ok: agent.ok,
          agent_id: AGENT,
          target_agent_ids: targets,
          webhook_url: toolWebhookUrl(),
          dispatcher_tools: DISPATCHER_TOOLS,
          attached_tools: attached,
          missing_from_agent: missing,
          workspace_tools_count: existingTools.length,
          workspace_tools_named: existingTools.map((t) => t.tool_config?.name).filter(Boolean),
          prompt_excerpt:
            agent.body?.conversation_config?.agent?.prompt?.prompt?.slice(0, 200) ?? null,
        });
      },
      POST: async ({ request }) => {
        const fail = checkAuth(request);
        if (fail) return fail;
        const apiKey = process.env.ELEVENLABS_API_KEY;
        if (!apiKey) return json({ error: "ELEVENLABS_API_KEY missing" }, 500);
        const toolBearer = process.env.ELEVENLABS_TOOL_SECRET;
        if (!toolBearer) return json({ error: "ELEVENLABS_TOOL_SECRET missing" }, 500);
        const { syncTargetAgentIds } = await import("@/lib/agent-assignments.server");
        // Default platform agent + every agent an admin assigned to a user, so
        // per-user agents always run the same tools and prompt.
        const targets = await syncTargetAgentIds();
        const AGENT = agentId();

        // 1) Upsert each canonical tool in the workspace tool registry.
        const existing = await listAllTools(apiKey);
        const byName = new Map(existing.map((t) => [t.tool_config?.name, t]));
        const defs = buildToolDefs(toolBearer);
        const resolved: { name: string; id: string; action: string }[] = [];
        const errors: { name: string; error: string }[] = [];
        for (const def of defs) {
          try {
            const found = byName.get(def.name);
            if (found) {
              const res = await elFetch(apiKey, `/v1/convai/tools/${found.id}`, {
                method: "PATCH",
                body: JSON.stringify({ tool_config: def }),
              });
              if (!res.ok) throw new Error(JSON.stringify(res.body));
              resolved.push({ name: def.name, id: found.id, action: "updated" });
            } else {
              const res = await elFetch(apiKey, `/v1/convai/tools`, {
                method: "POST",
                body: JSON.stringify({ tool_config: def }),
              });
              if (!res.ok) throw new Error(JSON.stringify(res.body));
              resolved.push({ name: def.name, id: res.body.id, action: "created" });
            }
          } catch (e) {
            // Keep the existing id attached so a transient failure never
            // strips a working tool off the agent.
            const found = byName.get(def.name);
            if (found) resolved.push({ name: def.name, id: found.id, action: "kept-existing" });
            errors.push({ name: def.name, error: e instanceof Error ? e.message : String(e) });
          }
        }

        // 2) Attach tool IDs + system prompt to the agent. If any canonical
        // tool could not be resolved to an id, skip the PATCH entirely rather
        // than publishing an agent with missing capabilities.
        const tool_ids = resolved.map((c) => c.id);
        const unresolved = DISPATCHER_TOOLS.filter((n) => !resolved.some((r) => r.name === n));
        if (unresolved.length) {
          return json(
            {
              ok: false,
              skipped_agent_patch: true,
              reason: "some tools failed to upsert; agent left untouched",
              unresolved,
              tool_errors: errors,
            },
            500,
          );
        }
        const patch = {
          conversation_config: {
            agent: {
              prompt: {
                prompt: SYSTEM_PROMPT,
                tool_ids,
              },
              first_message:
                "Hi — I've loaded your latest priorities, tasks, expenses, appointments, and lists. What would you like to do?",
              language: "en",
            },
          },
        };
        const agentResults: Array<{ agent_id: string; status: number; ok: boolean; error?: unknown }> = [];
        for (const target of targets) {
          const res = await elFetch(apiKey, `/v1/convai/agents/${target}`, {
            method: "PATCH",
            body: JSON.stringify(patch),
          });
          agentResults.push({
            agent_id: target,
            status: res.status,
            ok: res.ok,
            ...(res.ok ? {} : { error: res.body }),
          });
        }
        const allOk = agentResults.every((r) => r.ok);

        return json(
          {
            ok: allOk && errors.length === 0,
            agent_id: AGENT,
            target_agent_ids: targets,
            agents: agentResults,
            tool_upsert: resolved,
            tool_errors: errors,
            agent_patch_status: agentResults.find((r) => r.agent_id === AGENT)?.status ?? 0,
          },
          allOk && errors.length === 0 ? 200 : 500,
        );
      },
    },
  },
});
