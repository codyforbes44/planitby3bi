import { useSyncExternalStore } from "react";

/**
 * Sidebar arrangement preferences: item order per section plus pinned items.
 * Per-device choice, persisted in localStorage (no backend round trip on nav).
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

function write(next: SidebarLayout) {
  cache = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  listeners.forEach((l) => l());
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
