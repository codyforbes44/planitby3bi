import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home, CalendarDays, Star, ShoppingBasket, MoreHorizontal,
  Receipt, Coins, Archive, Lock, Settings as SettingsIcon, FolderCog, Phone,
} from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAreas } from "@/lib/data.functions";
import { iconFor } from "@/routes/_authenticated/areas";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetClose,
} from "@/components/ui/sheet";

const items = [
  { label: "Today", to: "/today" as const, icon: Home, exact: true },
  { label: "Calendar", to: "/calendar" as const, icon: CalendarDays },
  { label: "Grocery", to: "/grocery" as const, icon: ShoppingBasket },
  { label: "Priorities", to: "/priorities" as const, icon: Star },
];

const moreLinks = [
  { label: "Expenses", to: "/expenses" as const, icon: Receipt },
  { label: "One Off's", to: "/pawn" as const, icon: Coins },
  { label: "Calls", to: "/calls" as const, icon: Phone },
  { label: "History", to: "/history" as const, icon: Archive },
  { label: "Vault", to: "/vault" as const, icon: Lock },
  { label: "Manage categories", to: "/areas" as const, icon: FolderCog },
  { label: "Billing", to: "/billing" as const, icon: SettingsIcon },
  { label: "Settings", to: "/settings" as const, icon: SettingsIcon },
];

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const list = useServerFn(listAreas);
  const { data: areas = [] } = useQuery({ queryKey: ["areas"], queryFn: () => list({}) });
  return (
    <>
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
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex w-full min-h-14 flex-col items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground"
              aria-label="More"
            >
              <MoreHorizontal className="h-5 w-5" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 py-3">
            <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70">
              {moreLinks.map((it) => (
                <li key={it.to}>
                  <SheetClose asChild>
                    <Link to={it.to} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <it.icon className="h-4 w-4 text-muted-foreground" />
                      <span>{it.label}</span>
                    </Link>
                  </SheetClose>
                </li>
              ))}
            </ul>
            {areas.length > 0 && (
              <div>
                <div className="px-2 pb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                  Categories
                </div>
                <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-card/70">
                  {areas.map((a) => {
                    const Icon = iconFor(a.icon);
                    return (
                      <li key={a.id}>
                        <SheetClose asChild>
                          <Link
                            to="/area/$slug"
                            params={{ slug: a.slug }}
                            className="flex items-center gap-3 px-4 py-3 text-sm"
                          >
                            <Icon className="h-4 w-4 text-muted-foreground" />
                            <span>{a.name}</span>
                          </Link>
                        </SheetClose>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}