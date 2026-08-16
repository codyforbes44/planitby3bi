import { createFileRoute, Link, Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { Loader2, ShieldAlert, LayoutDashboard, Users, CreditCard, UsersRound, Mail, History, Mic, Bot } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — plan.It" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

const TABS = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { to: "/admin/families", label: "Families", icon: UsersRound },
  { to: "/admin/messages", label: "Messages", icon: Mail },
  { to: "/admin/audit", label: "Audit", icon: History },
  { to: "/admin/voice", label: "Voice", icon: Mic },
  { to: "/admin/agents", label: "Agents", icon: Bot },
] as const;

function AdminLayout() {
  const router = useRouter();
  const { data: isAdmin, isLoading } = useIsAdmin();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!isLoading && isAdmin === false) router.navigate({ to: "/today" });
  }, [isLoading, isAdmin, router]);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-3 font-serif text-2xl">Admins only</h1>
        <p className="mt-1 text-sm text-muted-foreground">You don't have access to this area.</p>
      </div>
    );
  }
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <header className="mb-6">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Internal</div>
        <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Admin console</h1>
      </header>
      <nav className="mb-6 flex flex-wrap gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => {
          const active = pathname === t.to || (t.to !== "/admin" && pathname.startsWith(t.to));
          return (
            <Link
              key={t.to}
              to={t.to}
              className={cn(
                "inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </Link>
          );
        })}
      </nav>
      <Outlet />
    </div>
  );
}