import { useSyncExternalStore } from "react";

/**
 * User-tunable notification & reminder preferences.
 * Persisted in localStorage only — they're per-device choices, not
 * shared cloud state, so there's no backend round-trip cost on every
 * reminder tick.
 */
export type Channels = { inApp: boolean; browser: boolean };
export type Sections = {
  priorities: boolean;
  expenses: boolean;
  pawn: boolean;
  tasks: boolean;
  grocery: boolean;
};
export type QuietHours = { enabled: boolean; start: string; end: string };

export type Settings = {
  channels: Channels;
  sections: Sections;
  /** Alert when an item is due within this many days (0 = on the day only). */
  leadDays: number;
  /** Minutes between background checks. */
  checkIntervalMin: number;
  /** Mute notifications between these wall-clock times (24h "HH:mm"). */
  quietHours: QuietHours;
  /** Re-alert the same item only after this many hours. */
  resnoozeHours: number;
  /** Play the OS notification sound (browser channel). */
  sound: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  channels: { inApp: true, browser: true },
  sections: { priorities: true, expenses: true, pawn: true, tasks: true, grocery: true },
  leadDays: 0,
  checkIntervalMin: 1,
  quietHours: { enabled: false, start: "22:00", end: "07:00" },
  resnoozeHours: 24,
  sound: true,
};

const KEY = "atelier.settings.v1";
const listeners = new Set<() => void>();
let cache: Settings | null = null;

function read(): Settings {
  if (cache) return cache;
  if (typeof window === "undefined") {
    cache = DEFAULT_SETTINGS;
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      cache = DEFAULT_SETTINGS;
    } else {
      const parsed = JSON.parse(raw);
      cache = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        channels: { ...DEFAULT_SETTINGS.channels, ...(parsed.channels ?? {}) },
        sections: { ...DEFAULT_SETTINGS.sections, ...(parsed.sections ?? {}) },
        quietHours: { ...DEFAULT_SETTINGS.quietHours, ...(parsed.quietHours ?? {}) },
      };
    }
  } catch {
    cache = DEFAULT_SETTINGS;
  }
  return cache!;
}

function write(next: Settings) {
  cache = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  listeners.forEach((l) => l());
}

export function getSettings(): Settings {
  return read();
}

export function setSettings(updater: (prev: Settings) => Settings) {
  write(updater(read()));
}

export function useSettings(): [Settings, (u: (p: Settings) => Settings) => void] {
  const value = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    read,
    () => DEFAULT_SETTINGS,
  );
  return [value, setSettings];
}

/** True when "now" falls inside the user's configured quiet window. */
export function isQuietNow(s: Settings, now: Date = new Date()): boolean {
  if (!s.quietHours.enabled) return false;
  const [sh, sm] = s.quietHours.start.split(":").map(Number);
  const [eh, em] = s.quietHours.end.split(":").map(Number);
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = (sh ?? 0) * 60 + (sm ?? 0);
  const end = (eh ?? 0) * 60 + (em ?? 0);
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}