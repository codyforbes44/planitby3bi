import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  Home, Star, Receipt, Coins, Hammer, Briefcase, ListChecks, LogOut,
  Settings as SettingsIcon, CalendarDays, CalendarClock, Archive, ShoppingBasket, FolderCog, CreditCard,
  Shield, Lock, Phone, Trash2,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAreas } from "@/lib/data.functions";
import { iconFor } from "@/routes/_authenticated/areas";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarHeader, SidebarFooter, useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { signOutAndRedirect } from "@/lib/auth";

const sections = [
  { title: "Today", url: "/today", icon: Home },
  { title: "Calendar", url: "/calendar", icon: CalendarDays },
  { title: "Appointments", url: "/appointments", icon: CalendarClock },
  { title: "Priorities", url: "/priorities", icon: Star },
  { title: "Expenses", url: "/expenses", icon: Receipt },
  { title: "One Off's", url: "/pawn", icon: Coins },
  { title: "Calls", url: "/calls", icon: Phone },
  { title: "Grocery", url: "/grocery", icon: ShoppingBasket },
  { title: "History", url: "/history", icon: Archive },
  { title: "Vault", url: "/vault", icon: Lock },
  { title: "Trash", url: "/trash", icon: Trash2 },
  { title: "Billing", url: "/billing", icon: CreditCard },
  { title: "Settings", url: "/settings", icon: SettingsIcon },
];
// Suppress unused warnings on previously-imported icons that still serve as
// fallbacks for user-defined area icons.
void Hammer; void Briefcase; void ListChecks;

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const list = useServerFn(listAreas);
  const { data: areas = [] } = useQuery({ queryKey: ["areas"], queryFn: () => list({}) });
  const { data: isAdmin } = useIsAdmin();
  const router = useRouter();
  const queryClient = useQueryClient();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground font-serif text-lg">
            ·
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <div className="font-serif text-base">plan.It</div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Personal OS
              </div>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {sections.map((s) => {
                const active = pathname === s.url || pathname.startsWith(s.url + "/");
                return (
                  <SidebarMenuItem key={s.url}>
                    <SidebarMenuButton asChild isActive={active} tooltip={s.title}>
                      <Link to={s.url} className="flex items-center gap-2">
                        <s.icon className="h-4 w-4" />
                        <span>{s.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Internal</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    tooltip="Admin"
                    isActive={pathname === "/admin" || pathname.startsWith("/admin/")}
                  >
                    <Link to="/admin" className="flex items-center gap-2">
                      <Shield className="h-4 w-4" />
                      <span>Admin</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Categories</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {areas.map((a) => {
                const Icon = iconFor(a.icon);
                const active = pathname === `/area/${a.slug}`;
                return (
                  <SidebarMenuItem key={a.id}>
                    <SidebarMenuButton asChild isActive={active} tooltip={a.name}>
                      <Link to="/area/$slug" params={{ slug: a.slug }} className="flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        <span>{a.name}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Manage categories" isActive={pathname === "/areas"}>
                  <Link to="/areas" className="flex items-center gap-2 text-muted-foreground">
                    <FolderCog className="h-4 w-4" />
                    <span>Manage</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3">
        <Button
          variant="ghost"
          size="sm"
          className="justify-start gap-2 text-muted-foreground"
          onClick={() => signOutAndRedirect(router, queryClient)}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span>Sign out</span>}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}