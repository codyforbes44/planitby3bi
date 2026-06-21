import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

type Reminder = { id: string; title: string; when: string };

export function useReminders(getDue: () => Reminder[]) {
  const fired = useRef<Set<string>>(new Set());
  const qc = useQueryClient();

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("__reminded") || "[]");
      fired.current = new Set(saved);
    } catch {}
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    const tick = () => {
      const due = getDue();
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      for (const r of due) {
        if (fired.current.has(r.id)) continue;
        try {
          new Notification(r.title, { body: r.when, tag: r.id });
        } catch {}
        fired.current.add(r.id);
      }
      sessionStorage.setItem("__reminded", JSON.stringify([...fired.current]));
    };

    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc]);
}