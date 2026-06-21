import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home, Star, Receipt, Coins, Hammer, Briefcase, ListChecks, Sparkles, LogOut,
  Settings as SettingsIcon, CalendarDays, Archive,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarHeader, SidebarFooter, useSidebar,
} from "@/components/ui/sidebar";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const sections = [
  { title: "Today", url: "/", icon: Home },
  { title: "Calendar", url: "/calendar", icon: CalendarDays },
  { title: "Priorities", url: "/priorities", icon: Star },
  { title: "Expenses", url: "/expenses", icon: Receipt },
  { title: "Pawn", url: "/pawn", icon: Coins },
  { title: "House", url: "/house", icon: Hammer },
  { title: "Business", url: "/business", icon: Briefcase },
  { title: "To-do", url: "/todo", icon: ListChecks },
  { title: "History", url: "/history", icon: Archive },
  { title: "Assistant", url: "/assistant", icon: Sparkles },
  { title: "Settings", url: "/settings", icon: SettingsIcon },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground font-serif text-lg">
            ·
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <div className="font-serif text-base">Atelier</div>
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
                const active = s.url === "/" ? pathname === "/" : pathname.startsWith(s.url);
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
      </SidebarContent>
      <SidebarFooter className="p-3">
        <Button
          variant="ghost"
          size="sm"
          className="justify-start gap-2 text-muted-foreground"
          onClick={() => supabase.auth.signOut()}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span>Sign out</span>}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}