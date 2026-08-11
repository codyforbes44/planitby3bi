import { useEffect, useSyncExternalStore } from "react";
import { getSidebarLayout, saveSidebarLayout } from "@/lib/profile.functions";

/**
 * Sidebar arrangement preferences: item order per section plus pinned items.
 * Saved to the signed-in user's profile so it follows them across devices,
 * with localStorage as an instant-render cache (no backend round trip on nav).
 * Keys are stable ids — route urls for Workspace, area slugs for Categories.
 */
export type SidebarSection = "workspace" | "categories";

export type SidebarLayout = {
  order: Record<SidebarSection, string[]>;
  pinned: string[];
};

export const DEFAULT_SIDEBAR_LAYOUT: SidebarLayout = {
  order: { workspace: [], categories: [] },
  pinned: [],
};

const KEY = "atelier.sidebar.layout.v1";
const listeners = new Set<() => void>();
let cache: SidebarLayout | null = null;

function read(): SidebarLayout {
  if (cache) return cache;
  if (typeof window === "undefined") {
    cache = DEFAULT_SIDEBAR_LAYOUT;
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    cache = {
      order: {
        workspace: Array.isArray(parsed?.order?.workspace) ? parsed.order.workspace : [],
        categories: Array.isArray(parsed?.order?.categories) ? parsed.order.categories : [],
      },
      pinned: Array.isArray(parsed?.pinned) ? parsed.pinned : [],
    };
  } catch {
    cache = DEFAULT_SIDEBAR_LAYOUT;
  }
  return cache!;
}

function setLocal(next: SidebarLayout) {
  cache = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  listeners.forEach((l) => l());
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function write(next: SidebarLayout) {
  setLocal(next);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void saveSidebarLayout({ data: next }).catch(() => {});
  }, 400);
}

/**
 * Pulls the server copy once per mount so a fresh device/session inherits the
 * saved arrangement. Local edits made after hydration win (write() re-syncs).
 */
export function useSidebarLayoutSync() {
  useEffect(() => {
    let alive = true;
    void getSidebarLayout()
      .then((remote) => {
        if (!alive || !remote) return;
        const local = read();
        if (JSON.stringify(local) === JSON.stringify(remote)) return;
        setLocal(remote);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
}

export function useSidebarLayout(): [SidebarLayout, (u: (p: SidebarLayout) => SidebarLayout) => void] {
  const value = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    read,
    () => DEFAULT_SIDEBAR_LAYOUT,
  );
  return [value, (updater) => write(updater(read()))];
}

/** Sort `items` by the saved order, keeping unknown/new items in their natural spot. */
export function applyOrder<T>(items: T[], keyOf: (i: T) => string, order: string[]): T[] {
  if (!order.length) return items;
  const rank = new Map(order.map((k, i) => [k, i]));
  return items
    .map((item, i) => ({ item, i, r: rank.get(keyOf(item)) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.item);
}

/** Move the item at `index` by `delta` positions, returning the new key order. */
export function moveKey(keys: string[], index: number, delta: number): string[] {
  const next = [...keys];
  const to = index + delta;
  if (to < 0 || to >= next.length) return next;
  const [k] = next.splice(index, 1);
  next.splice(to, 0, k!);
  return next;
}

export function togglePinned(pinned: string[], key: string): string[] {
  return pinned.includes(key) ? pinned.filter((p) => p !== key) : [...pinned, key];
}

export function resetLayout() {
  write(DEFAULT_SIDEBAR_LAYOUT);
}
