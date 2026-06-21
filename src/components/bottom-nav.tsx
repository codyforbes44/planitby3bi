import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Star, Receipt, ListChecks, Sparkles } from "lucide-react";

type Item = { label: string; to: string; icon: typeof Home; exact?: boolean };
const items: Item[] = [
  { label: "Today", to: "/", icon: Home, exact: true },
  { label: "Priorities", to: "/priorities", icon: Star },
  { label: "Expenses", to: "/expenses", icon: Receipt },
  { label: "Tasks", to: "/todo", icon: ListChecks },
  { label: "Assistant", to: "/assistant", icon: Sparkles },
];

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background/95 backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-5">
        {items.map((it) => {
          const active = it.exact ? pathname === it.to : pathname.startsWith(it.to);
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] uppercase tracking-wider transition ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <it.icon className="h-5 w-5" />
                <span>{it.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}