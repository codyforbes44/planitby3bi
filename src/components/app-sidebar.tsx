import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { useState } from "react";
import logoAsset from "@/assets/planit-logo.svg.asset.json";
import { BRAND_NAME } from "@/lib/plans";
import {
  Home, Star, Receipt, Hammer, Briefcase, ListChecks, LogOut,
  Settings as SettingsIcon, CalendarDays, CalendarClock, Archive, ShoppingBasket, FolderCog, CreditCard,
  Shield, Lock, Phone, Contact, Trash2, Pin, PinOff, ChevronUp, ChevronDown, Check, SlidersHorizontal, RotateCcw,
  FileText, Bot,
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
import {
  applyOrder, moveKey, resetLayout, togglePinned, useSidebarLayout, useSidebarLayoutSync,
  type SidebarSection,
} from "@/lib/sidebar-layout";

type NavItem = {
  key: string;
  title: string;
  icon: ComponentType<{ className?: string }>;
  to: string;
  params?: Record<string, string>;
  muted?: boolean;
};

const sections: NavItem[] = [
  { key: "/today", title: "Today", icon: Home, to: "/today" },
  { key: "/calendar", title: "Calendar", icon: CalendarDays, to: "/calendar" },
  { key: "/appointments", title: "Appointments", icon: CalendarClock, to: "/appointments" },
  { key: "/priorities", title: "Priorities", icon: Star, to: "/priorities" },
  { key: "/expenses", title: "Expenses", icon: Receipt, to: "/expenses" },
  { key: "/calls", title: "Calls", icon: Phone, to: "/calls" },
  { key: "/contacts", title: "Contacts", icon: Contact, to: "/contacts" },
  { key: "/grocery", title: "Grocery", icon: ShoppingBasket, to: "/grocery" },
  { key: "/documents", title: "Documents", icon: FileText, to: "/documents" },
  { key: "/history", title: "History", icon: Archive, to: "/history" },
  { key: "/vault", title: "Vault", icon: Lock, to: "/vault" },
  { key: "/trash", title: "Trash", icon: Trash2, to: "/trash" },
  { key: "/billing", title: "Billing", icon: CreditCard, to: "/billing" },
  { key: "/agent-profiles", title: "Agent profiles", icon: Contact, to: "/agent-profiles" },
  { key: "/agent-studio", title: "Agent studio", icon: Bot, to: "/agent-studio" },
  { key: "/settings", title: "Settings", icon: SettingsIcon, to: "/settings" },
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
  const [layout, setLayout] = useSidebarLayout();
  useSidebarLayoutSync();
  const [editing, setEditing] = useState(false);
  const canEdit = Boolean(isAdmin) && !collapsed;

  const categoryItems: NavItem[] = areas.map((a) => ({
    key: `area:${a.slug}`,
    title: a.name,
    icon: iconFor(a.icon),
    to: "/area/$slug",
    params: { slug: a.slug },
  }));

  const workspace = applyOrder(sections, (i) => i.key, layout.order.workspace);
  const categories = applyOrder(categoryItems, (i) => i.key, layout.order.categories);

  const isPinned = (k: string) => layout.pinned.includes(k);
  const pinnedItems = [...workspace, ...categories].filter((i) => isPinned(i.key));
  const unpinned = (items: NavItem[]) => (editing ? items : items.filter((i) => !isPinned(i.key)));

  const isActive = (item: NavItem) =>
    item.params
      ? pathname === `/area/${item.params["slug"]}`
      : pathname === item.to || pathname.startsWith(item.to + "/");

  function move(section: SidebarSection, items: NavItem[], index: number, delta: number) {
    const keys = items.map((i) => i.key);
    setLayout((prev) => ({
      ...prev,
      order: { ...prev.order, [section]: moveKey(keys, index, delta) },
    }));
  }

  function renderRow(
    item: NavItem,
    opts: { section?: SidebarSection; items?: NavItem[]; index?: number } = {},
  ) {
    const { section, items, index } = opts;
    const editable = editing && section && items && index !== undefined;
    return (
      <SidebarMenuItem key={item.key}>
        {editable ? (
          <div className="flex items-center gap-1 rounded-md px-2 py-1.5 text-sm">
            <item.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="flex-1 truncate">{item.title}</span>
            <IconBtn
              label={`Move ${item.title} up`}
              disabled={index === 0}
              onClick={() => move(section, items, index, -1)}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </IconBtn>
            <IconBtn
              label={`Move ${item.title} down`}
              disabled={index === items.length - 1}
              onClick={() => move(section, items, index, 1)}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </IconBtn>
            <IconBtn
              label={isPinned(item.key) ? `Unpin ${item.title}` : `Pin ${item.title}`}
              active={isPinned(item.key)}
              onClick={() => setLayout((prev) => ({ ...prev, pinned: togglePinned(prev.pinned, item.key) }))}
            >
              {isPinned(item.key) ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </IconBtn>
          </div>
        ) : (
          <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.title}>
            <Link
              to={item.to}
              {...(item.params ? { params: item.params } : {})}
              className={`flex items-center gap-2 ${item.muted ? "text-muted-foreground" : ""}`}
            >
              <item.icon className="h-4 w-4" />
              <span>{item.title}</span>
              {isPinned(item.key) && !collapsed && (
                <Pin className="ml-auto h-3 w-3 text-muted-foreground" aria-label="Pinned" />
              )}
            </Link>
          </SidebarMenuButton>
        )}
      </SidebarMenuItem>
    );
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-4">
        <div className="flex items-center gap-2">
          <img src={logoAsset.url} alt="" width={32} height={32} className="h-8 w-8 shrink-0" />
          {!collapsed && (
            <div className="leading-tight">
              <div className="font-serif text-base">{BRAND_NAME}</div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Personal OS
              </div>
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-label={editing ? "Done arranging menu" : "Arrange menu"}
              title={editing ? "Done arranging menu" : "Arrange menu"}
              className="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {editing ? <Check className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
            </button>
          )}
        </div>
        {canEdit && editing && (
          <button
            type="button"
            onClick={resetLayout}
            className="mt-3 inline-flex items-center gap-1.5 self-start rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
          >
            <RotateCcw className="h-3 w-3" /> Reset arrangement
          </button>
        )}
      </SidebarHeader>
      <SidebarContent>
        {!editing && pinnedItems.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Pinned</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{pinnedItems.map((item) => renderRow(item))}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {unpinned(workspace).map((item) =>
                renderRow(item, {
                  section: "workspace",
                  items: workspace,
                  index: workspace.indexOf(item),
                }),
              )}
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
              {unpinned(categories).map((item) =>
                renderRow(item, {
                  section: "categories",
                  items: categories,
                  index: categories.indexOf(item),
                }),
              )}
              {!editing && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Manage categories" isActive={pathname === "/areas"}>
                    <Link to="/areas" className="flex items-center gap-2 text-muted-foreground">
                      <FolderCog className="h-4 w-4" />
                      <span>Manage</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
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

function IconBtn({
  label, onClick, disabled, active, children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`rounded p-1 transition hover:bg-muted disabled:opacity-30 ${
        active ? "text-primary" : "text-muted-foreground"
      }`}
    >
      {children}
    </button>
  );
}
