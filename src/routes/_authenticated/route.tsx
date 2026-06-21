import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Toaster } from "@/components/ui/sonner";
import { seedInitial, getDashboard } from "@/lib/data.functions";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useReminders } from "@/hooks/use-reminders";
import { ExportMenu } from "@/components/export-menu";
import { differenceInCalendarDays, parseISO } from "date-fns";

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
  const router = useRouter();
  const dash = useServerFn(getDashboard);

  const { data } = useQuery({ queryKey: ["dashboard"], queryFn: () => dash({}), refetchInterval: 60_000 });

  useReminders(() => {
    if (!data) return [];
    const today = new Date();
    const due: { id: string; title: string; when: string }[] = [];
    const isAlertable = (date: string | null | undefined) => {
      if (!date) return false;
      const d = differenceInCalendarDays(parseISO(date), today);
      return d <= 0;
    };
    for (const t of data.tasks ?? []) {
      if (!t.done && isAlertable(t.due_date)) due.push({ id: `task-${t.id}`, title: `Task due: ${t.title}`, when: t.due_date ?? "" });
    }
    for (const p of data.priorities ?? []) {
      if (!p.done && isAlertable(p.due_date)) due.push({ id: `prio-${p.id}`, title: `Priority due: ${p.title}`, when: p.due_date ?? "" });
    }
    for (const e of data.expenses ?? []) {
      if (!e.paid && isAlertable(e.due_date)) due.push({ id: `exp-${e.id}`, title: `Bill due: ${e.name}`, when: `$${Number(e.amount).toFixed(0)} on ${e.due_date}` });
    }
    for (const p of data.pawn ?? []) {
      if (p.status === "active" && isAlertable(p.deadline)) due.push({ id: `pawn-${p.id}`, title: `Pawn deadline: ${p.item}`, when: p.deadline ?? "" });
    }
    return due;
  });

  useEffect(() => {
    seed({}).catch(() => {});
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.navigate({ to: "/auth" });
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col">
          <header className="h-12 flex items-center gap-2 border-b border-border/60 px-3 bg-background/80 backdrop-blur sticky top-0 z-10">
            <SidebarTrigger />
            <div className="text-xs text-muted-foreground font-serif italic">Slow down. One thing at a time.</div>
            <div className="ml-auto"><ExportMenu /></div>
          </header>
          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
      <Toaster richColors position="bottom-right" />
    </SidebarProvider>
  );
}