import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const GOOGLE_API_BASE = "https://www.googleapis.com/calendar/v3";
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

export function getRedirectUri(origin: string): string {
  return `${origin.replace(/\/$/, "")}/api/public/google/oauth/callback`;
}

function getStateSecret(): string {
  const s = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!s) throw new Error("Missing secret to sign OAuth state");
  return s;
}

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmac(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getStateSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return b64url(sig);
}

export async function signState(data: { uid: string; ts: number }): Promise<string> {
  const payload = b64url(new TextEncoder().encode(JSON.stringify(data)));
  const sig = await hmac(payload);
  return `${payload}.${sig}`;
}

export async function verifyState(state: string): Promise<{ uid: string; ts: number } | null> {
  const [payload, sig] = state.split(".");
  if (!payload || !sig) return null;
  const expected = await hmac(payload);
  if (expected !== sig) return null;
  try {
    const json = new TextDecoder().decode(b64urlDecode(payload));
    const data = JSON.parse(json) as { uid: string; ts: number };
    if (Date.now() - data.ts > 10 * 60_000) return null; // 10 min
    return data;
  } catch {
    return null;
  }
}

export function buildAuthUrl(origin: string, state: string): string {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) throw new Error("GOOGLE_OAUTH_CLIENT_ID is not configured");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(origin),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    scope: GOOGLE_SCOPES,
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
  scope: string;
  id_token?: string;
};

export async function exchangeCode(code: string, origin: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID!;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET!;
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: getRedirectUri(origin),
    grant_type: "authorization_code",
  });
  const r = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!r.ok) throw new Error(`google token exchange failed: ${r.status} ${await r.text()}`);
  return (await r.json()) as TokenResponse;
}

async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
    client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const r = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!r.ok) throw new Error(`google token refresh failed: ${r.status} ${await r.text()}`);
  return (await r.json()) as TokenResponse;
}

export async function fetchUserEmail(accessToken: string): Promise<string | null> {
  try {
    const r = await fetch(GOOGLE_USERINFO_URL, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { email?: string };
    return j.email ?? null;
  } catch {
    return null;
  }
}

function adminClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export async function saveTokens(
  userId: string,
  tokens: TokenResponse,
  email: string | null,
) {
  const admin = adminClient();
  const expires_at = new Date(Date.now() + (tokens.expires_in - 60) * 1000).toISOString();
  // refresh_token only returned on first consent; preserve existing on refresh
  const existing = await admin
    .from("google_calendar_tokens")
    .select("refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  const refresh_token = tokens.refresh_token ?? existing.data?.refresh_token;
  if (!refresh_token) throw new Error("No refresh_token available; please reconnect with consent");
  const { error } = await admin.from("google_calendar_tokens").upsert({
    user_id: userId,
    google_email: email,
    access_token: tokens.access_token,
    refresh_token,
    token_type: tokens.token_type,
    scope: tokens.scope,
    expires_at,
  });
  if (error) throw new Error(error.message);
}

async function getValidAccessToken(userId: string): Promise<{ token: string; calendarId: string } | null> {
  const admin = adminClient();
  const { data, error } = await admin
    .from("google_calendar_tokens")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const expiresMs = new Date(data.expires_at).getTime();
  if (expiresMs > Date.now() + 30_000) {
    return { token: data.access_token, calendarId: data.calendar_id };
  }
  const refreshed = await refreshAccessToken(data.refresh_token);
  await saveTokens(userId, refreshed, data.google_email);
  return { token: refreshed.access_token, calendarId: data.calendar_id };
}

export async function disconnectUser(userId: string) {
  const admin = adminClient();
  // Best-effort revoke
  const { data } = await admin
    .from("google_calendar_tokens")
    .select("refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (data?.refresh_token) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data.refresh_token)}`, {
        method: "POST",
      });
    } catch {/* ignore */}
  }
  await admin.from("google_calendar_tokens").delete().eq("user_id", userId);
}

// ---- Calendar event sync ----

type AppointmentRow = {
  id: string;
  title: string;
  location: string | null;
  notes: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  recurrence: string;
  recur_interval: number;
  byweekday: string[] | null;
  google_event_id: string | null;
  google_calendar_id: string | null;
};

const WD_ORDER = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function buildRecurrenceRule(a: AppointmentRow): string[] | undefined {
  const r = a.recurrence;
  if (!r || r === "none") return undefined;
  const interval = Math.max(1, a.recur_interval || 1);
  const map: Record<string, string> = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY", custom: "DAILY" };
  let freq = map[r] ?? "DAILY";
  let parts = [`FREQ=${freq}`, `INTERVAL=${interval}`];
  if (a.byweekday && a.byweekday.length > 0) {
    const sorted = [...a.byweekday].sort((x, y) => WD_ORDER.indexOf(x) - WD_ORDER.indexOf(y));
    parts = [`FREQ=WEEKLY`, `INTERVAL=${interval}`, `BYDAY=${sorted.join(",")}`];
  }
  return [`RRULE:${parts.join(";")}`];
}

function buildEventBody(a: AppointmentRow) {
  const body: Record<string, unknown> = {
    summary: a.title,
    description: a.notes ?? undefined,
    location: a.location ?? undefined,
  };
  if (a.all_day) {
    const startDate = a.starts_at.slice(0, 10);
    const endIso = a.ends_at ?? a.starts_at;
    const endDate = new Date(new Date(endIso).getTime() + (a.ends_at ? 0 : 24 * 3600_000))
      .toISOString()
      .slice(0, 10);
    body.start = { date: startDate };
    body.end = { date: endDate };
  } else {
    const end = a.ends_at ?? new Date(new Date(a.starts_at).getTime() + 60 * 60_000).toISOString();
    body.start = { dateTime: a.starts_at };
    body.end = { dateTime: end };
  }
  const rrule = buildRecurrenceRule(a);
  if (rrule) body.recurrence = rrule;
  return body;
}

async function gcalFetch(token: string, path: string, init?: RequestInit) {
  const r = await fetch(`${GOOGLE_API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
  });
  if (!r.ok && r.status !== 404 && r.status !== 410) {
    throw new Error(`google calendar ${path} failed: ${r.status} ${await r.text()}`);
  }
  return r;
}

export async function syncAppointmentToGoogle(userId: string, appointmentId: string): Promise<{ event_id: string; calendar_id: string } | null> {
  const cred = await getValidAccessToken(userId);
  if (!cred) return null;
  const admin = adminClient();
  const { data: a, error } = await admin
    .from("appointments")
    .select("id,title,location,notes,starts_at,ends_at,all_day,recurrence,recur_interval,byweekday,google_event_id,google_calendar_id,user_id,deleted_at")
    .eq("id", appointmentId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!a) return null;
  if (a.deleted_at) {
    if (a.google_event_id && a.google_calendar_id) {
      await gcalFetch(cred.token, `/calendars/${encodeURIComponent(a.google_calendar_id)}/events/${a.google_event_id}`, { method: "DELETE" });
      await admin.from("appointments").update({ google_event_id: null, google_calendar_id: null }).eq("id", a.id);
    }
    return null;
  }
  const body = buildEventBody(a as AppointmentRow);
  const calendarId = a.google_calendar_id ?? cred.calendarId;
  let eventId = a.google_event_id;
  if (eventId) {
    const r = await gcalFetch(cred.token, `/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`, { method: "PUT", body: JSON.stringify(body) });
    if (r.status === 404 || r.status === 410) eventId = null;
  }
  if (!eventId) {
    const r = await gcalFetch(cred.token, `/calendars/${encodeURIComponent(calendarId)}/events`, { method: "POST", body: JSON.stringify(body) });
    const json = (await r.json()) as { id: string };
    eventId = json.id;
  }
  await admin
    .from("appointments")
    .update({ google_event_id: eventId, google_calendar_id: calendarId })
    .eq("id", a.id);
  return { event_id: eventId!, calendar_id: calendarId };
}

export async function deleteGoogleEventForAppointment(userId: string, appointmentId: string) {
  const cred = await getValidAccessToken(userId);
  if (!cred) return;
  const admin = adminClient();
  const { data: a } = await admin
    .from("appointments")
    .select("google_event_id,google_calendar_id")
    .eq("id", appointmentId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!a?.google_event_id || !a.google_calendar_id) return;
  await gcalFetch(cred.token, `/calendars/${encodeURIComponent(a.google_calendar_id)}/events/${a.google_event_id}`, { method: "DELETE" });
  await admin.from("appointments").update({ google_event_id: null, google_calendar_id: null }).eq("id", appointmentId);
}