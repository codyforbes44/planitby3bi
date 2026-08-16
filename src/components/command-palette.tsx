import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { searchAll, type SearchHit } from "@/lib/data.functions";
import {
  CalendarDays,
  CheckSquare,
  CreditCard,
  FileText,
  Flag,
  Home,
  ListTodo,
  Package,
  Search,
  Settings,
  ShoppingCart,
  Trash2,
  Wallet,
} from "lucide-react";

const QUICK_NAV: { label: string; to: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { label: "Today", to: "/today", icon: CalendarDays },
  { label: "Priorities", to: "/priorities", icon: Flag },
  { label: "Expenses", to: "/expenses", icon: Wallet },
  { label: "One Off's", to: "/pawn", icon: Package },
  { label: "Grocery", to: "/grocery", icon: ShoppingCart },
  { label: "To-do", to: "/todo", icon: ListTodo },
  { label: "House", to: "/house", icon: Home },
  { label: "Business", to: "/business", icon: CheckSquare },
  { label: "Vault", to: "/vault", icon: FileText },
  { label: "Billing", to: "/billing", icon: CreditCard },
  { label: "Trash", to: "/trash", icon: Trash2 },
  { label: "Settings", to: "/settings", icon: Settings },
];

const KIND_META: Record<SearchHit["kind"], { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  priority: { label: "Priorities", icon: Flag },
  task: { label: "Tasks", icon: CheckSquare },
  expense: { label: "Expenses", icon: Wallet },
  pawn: { label: "One Off's", icon: Package },
  note: { label: "Vault", icon: FileText },
};

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent("planit:open-command-palette"));
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const search = useServerFn(searchAll);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("planit:open-command-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("planit:open-command-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const trimmed = q.trim();
  const { data: hits = [], isFetching } = useQuery({
    queryKey: ["search-all", trimmed],
    queryFn: () => search({ data: { q: trimmed } }),
    enabled: open && trimmed.length >= 2,
    staleTime: 15_000,
  });

  const grouped = useMemo(() => {
    const out: Record<SearchHit["kind"], SearchHit[]> = {
      priority: [], task: [], expense: [], pawn: [], note: [],
    };
    for (const h of hits) out[h.kind].push(h);
    return out;
  }, [hits]);

  const go = (to: string) => {
    setOpen(false);
    navigate({ to });
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput
        value={q}
        onValueChange={setQ}
        placeholder="Search priorities, tasks, expenses, notes…"
      />
      <CommandList>
        {trimmed.length < 2 && (
          <CommandGroup heading="Jump to">
            {QUICK_NAV.map((n) => {
              const Icon = n.icon;
              return (
                <CommandItem key={n.to} value={n.label} onSelect={() => go(n.to)}>
                  <Icon className="mr-2" />
                  <span>{n.label}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {trimmed.length >= 2 && (
          <>
            <CommandEmpty>
              {isFetching ? "Searching…" : "No matches"}
            </CommandEmpty>
            {(Object.keys(grouped) as SearchHit["kind"][]).map((kind) => {
              const rows = grouped[kind];
              if (rows.length === 0) return null;
              const meta = KIND_META[kind];
              const Icon = meta.icon;
              return (
                <CommandGroup key={kind} heading={meta.label}>
                  {rows.map((r) => (
                    <CommandItem
                      key={`${kind}-${r.id}`}
                      value={`${kind}-${r.id}-${r.title}`}
                      onSelect={() => go(r.to)}
                    >
                      <Icon className="mr-2" />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate">{r.title}</span>
                        {r.subtitle && (
                          <span className="truncate text-xs text-muted-foreground">{r.subtitle}</span>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
            <CommandSeparator />
            <CommandGroup heading="Tips">
              <CommandItem disabled value="tip">
                <Search className="mr-2" />
                <span>Press ⌘K / Ctrl+K anywhere to open</span>
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}