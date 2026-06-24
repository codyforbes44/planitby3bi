import { format } from "date-fns";

export type AppointmentLike = {
  id: string;
  title: string;
  location?: string | null;
  notes?: string | null;
  starts_at: string;
  ends_at?: string | null;
  all_day?: boolean;
  recurrence?: string;
  recur_interval?: number;
  byweekday?: string[];
};

const WD_ORDER = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export const WEEKDAY_LABELS: Record<string, string> = {
  SU: "Sun", MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat",
};

function fmtUtc(iso: string, allDay = false): string {
  const d = new Date(iso);
  if (allDay) return format(d, "yyyyMMdd");
  // Google Calendar expects UTC compact form: YYYYMMDDTHHMMSSZ
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function defaultEnd(a: AppointmentLike): string {
  if (a.ends_at) return a.ends_at;
  if (a.all_day) {
    const d = new Date(a.starts_at);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString();
  }
  const d = new Date(a.starts_at);
  d.setUTCMinutes(d.getUTCMinutes() + 60);
  return d.toISOString();
}

function rrule(a: AppointmentLike): string | null {
  const r = a.recurrence ?? "none";
  if (r === "none") return null;
  const interval = Math.max(1, a.recur_interval ?? 1);
  const map: Record<string, string> = {
    daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY", custom: "DAILY",
  };
  let freq = map[r] ?? "DAILY";
  let parts = [`FREQ=${freq}`, `INTERVAL=${interval}`];
  if (a.byweekday && a.byweekday.length > 0) {
    // Specific weekdays imply weekly cadence
    freq = "WEEKLY";
    parts = [`FREQ=WEEKLY`, `INTERVAL=${interval}`];
    const sorted = [...a.byweekday].sort((x, y) => WD_ORDER.indexOf(x as any) - WD_ORDER.indexOf(y as any));
    parts.push(`BYDAY=${sorted.join(",")}`);
  }
  return parts.join(";");
}

export function googleCalendarUrl(a: AppointmentLike): string {
  const dates = `${fmtUtc(a.starts_at, a.all_day)}/${fmtUtc(defaultEnd(a), a.all_day)}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: a.title,
    dates,
    details: a.notes ?? "",
    location: a.location ?? "",
  });
  const rr = rrule(a);
  if (rr) params.append("recur", `RRULE:${rr}`);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function icsEscape(v: string): string {
  return v.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
}

export function icsForAppointment(a: AppointmentLike): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plan.It//Appointments//EN",
    "BEGIN:VEVENT",
    `UID:${a.id}@plan.it`,
    `DTSTAMP:${fmtUtc(new Date().toISOString())}`,
    a.all_day
      ? `DTSTART;VALUE=DATE:${fmtUtc(a.starts_at, true)}`
      : `DTSTART:${fmtUtc(a.starts_at)}`,
    a.all_day
      ? `DTEND;VALUE=DATE:${fmtUtc(defaultEnd(a), true)}`
      : `DTEND:${fmtUtc(defaultEnd(a))}`,
    `SUMMARY:${icsEscape(a.title)}`,
  ];
  if (a.location) lines.push(`LOCATION:${icsEscape(a.location)}`);
  if (a.notes) lines.push(`DESCRIPTION:${icsEscape(a.notes)}`);
  const rr = rrule(a);
  if (rr) lines.push(`RRULE:${rr}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadIcs(a: AppointmentLike) {
  const blob = new Blob([icsForAppointment(a)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${a.title.replace(/[^\w-]+/g, "_")}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}