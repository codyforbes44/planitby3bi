import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { getSettings, isQuietNow } from "@/lib/settings";

export type Reminder = {
  id: string;
  title: string;
  when: string;
  /** Section the item belongs to, used to honor per-section mutes. */
  section: "priorities" | "expenses" | "pawn" | "tasks" | "grocery";
};

const FIRED_KEY = "atelier.reminders.fired.v1";

function loadFired(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(FIRED_KEY) || "{}"); } catch { return {}; }
}
function saveFired(map: Record<string, number>) {
  try { localStorage.setItem(FIRED_KEY, JSON.stringify(map)); } catch {}
}

export function useReminders(getDue: () => Reminder[]) {
  const fired = useRef<Record<string, number>>({});

  useEffect(() => {
    fired.current = loadFired();
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      const s = getSettings();
      if (s.channels.browser) Notification.requestPermission().catch(() => {});
    }

    const tick = () => {
      const s = getSettings();
      if (isQuietNow(s)) return;
      const due = getDue().filter((r) => s.sections[r.section]);
      const now = Date.now();
      const resnoozeMs = s.resnoozeHours * 3600_000;

      for (const r of due) {
        const last = fired.current[r.id];
        if (last && now - last < resnoozeMs) continue;

        if (s.channels.inApp) {
          toast(r.title, { description: r.when, id: r.id });
        }
        if (
          s.channels.browser &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(r.title, { body: r.when, tag: r.id, silent: !s.sound });
          } catch {}
        }
        fired.current[r.id] = now;
      }
      saveFired(fired.current);
    };

    tick();
    const interval = Math.max(1, getSettings().checkIntervalMin) * 60_000;
    const t = setInterval(tick, interval);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}