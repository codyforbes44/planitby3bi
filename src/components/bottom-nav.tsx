import { Link, useRouterState } from "@tanstack/react-router";
import { Home, CalendarDays, Star, Receipt, ListChecks } from "lucide-react";

const items = [
  { label: "Today", to: "/" as const, icon: Home, exact: true },
  { label: "Calendar", to: "/calendar" as const, icon: CalendarDays },
  { label: "Priorities", to: "/priorities" as const, icon: Star },
  { label: "Expenses", to: "/expenses" as const, icon: Receipt },
  { label: "Tasks", to: "/todo" as const, icon: ListChecks },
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