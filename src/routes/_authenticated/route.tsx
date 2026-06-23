import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Toaster } from "@/components/ui/sonner";
import { seedInitial, getDashboard } from "@/lib/data.functions";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useReminders, type Reminder } from "@/hooks/use-reminders";
import { ExportMenu } from "@/components/export-menu";
import { BottomNav } from "@/components/bottom-nav";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { TrialBanner } from "@/components/paywall-banner";
import { AiBubbleSlot } from "@/components/ai-bubble";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { CommandPalette } from "@/components/command-palette";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const seed = useServerFn(seedInitial);
  const dash = useServerFn(getDashboard);

  const { data } = useQuery({ queryKey: ["dashboard"], queryFn: () => dash({}), refetchInterval: 60_000 });

  useReminders(() => {
    if (!data) return [];
    const today = new Date();
    const due: Reminder[] = [];
    const isAlertable = (date: string | null | undefined) => {
      if (!date) return false;
      const d = differenceInCalendarDays(parseISO(date), today);
      return d <= 0;
    };
    for (const t of data.tasks ?? []) {
      if (!t.done && isAlertable(t.due_date)) due.push({ section: "tasks", id: `task-${t.id}`, title: `Task due: ${t.title}`, when: t.due_date ?? "" });
    }
    for (const p of data.priorities ?? []) {
      if (!p.done && isAlertable(p.due_date)) due.push({ section: "priorities", id: `prio-${p.id}`, title: `Priority due: ${p.title}`, when: p.due_date ?? "" });
    }
    for (const e of data.expenses ?? []) {
      if (!e.paid && isAlertable(e.due_date)) due.push({ section: "expenses", id: `exp-${e.id}`, title: `Bill due: ${e.name}`, when: `$${Number(e.amount).toFixed(0)} on ${e.due_date}` });
    }
    for (const p of data.pawn ?? []) {
      if (p.status === "active" && isAlertable(p.deadline)) due.push({ section: "pawn", id: `pawn-${p.id}`, title: `One Off's deadline: ${p.item}`, when: p.deadline ?? "" });
    }
    return due;
  });

  useEffect(() => {
    seed({}).catch(() => {});
  }, []);

  return (
    <ConfirmProvider>
      <SidebarProvider>
        <div className="flex min-h-dvh w-full bg-background">
          <AppSidebar />
          <div className="flex flex-1 flex-col min-w-0">
            <AppHeader />
            <TrialBanner />
            <main className="flex-1 pb-16 md:pb-0">
              <Outlet />
            </main>
            <BottomNav />
          </div>
        </div>
        <AiBubbleSlot />
        <CommandPalette />
        <Toaster richColors position="top-center" />
      </SidebarProvider>
    </ConfirmProvider>
  );
}

const SECTION_TITLES: Record<string, string> = {
  "/today": "Today",
  "/calendar": "Calendar",
  "/priorities": "Priorities",
  "/expenses": "Expenses",
  "/pawn": "One Off's",
  "/grocery": "Grocery",
  "/history": "History",
  "/areas": "Categories",
  "/billing": "Billing",
  "/settings": "Settings",
  "/vault": "Vault",
  "/calls": "Calls",
  "/todo": "To-do",
  "/house": "House",
  "/business": "Business",
};

function AppHeader() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  let title = SECTION_TITLES[pathname] ?? "";
  if (!title) {
    const areaMatch = pathname.match(/^\/area\/([^/]+)/);
    if (areaMatch) {
      const slug = decodeURIComponent(areaMatch[1]);
      title = slug.charAt(0).toUpperCase() + slug.slice(1);
    } else if (pathname.startsWith("/admin")) {
      title = "Admin";
    }
  }
  return (
    <header
      className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border/60 bg-background/85 px-3 backdrop-blur"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <SidebarTrigger className="h-10 w-10" />
      <div className="min-w-0 flex-1">
        <span className="block truncate font-serif text-base sm:text-lg">{title}</span>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="gap-2 text-muted-foreground"
        onClick={() => {
          window.dispatchEvent(
            new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
          );
        }}
        aria-label="Search"
      >
        <Search className="h-4 w-4" />
        <kbd className="pointer-events-none hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium sm:inline-flex">
          ⌘K
        </kbd>
      </Button>
      <ExportMenu />
    </header>
  );
}