import { memo, ReactNode, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Search, X, Trash2, SlidersHorizontal } from "lucide-react";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetFooter, SheetClose,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Label } from "@/components/ui/label";

export type SortOption = { value: string; label: string };

function ListToolbarImpl({
  q, onQ, sort, onSort, sortOptions, status, onStatus, statusOptions, extras,
}: {
  q: string;
  onQ: (v: string) => void;
  sort: string;
  onSort: (v: string) => void;
  sortOptions: SortOption[];
  status?: string;
  onStatus?: (v: string) => void;
  statusOptions?: SortOption[];
  extras?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const activeFilters =
    (status && status !== "all" && status !== "open" && status !== "active" ? 1 : 0) +
    (sort && sort !== (sortOptions[0]?.value ?? "") ? 1 : 0);

  return (
    <div className="mb-3 space-y-2">
      {/* Mobile: search + filter button */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => onQ(e.target.value)}
            placeholder="Search…"
            className="h-11 bg-card pl-9"
            aria-label="Search"
          />
        </div>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="relative h-11 w-11 shrink-0" aria-label="Filters">
              <SlidersHorizontal className="h-4 w-4" />
              {activeFilters > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                  {activeFilters}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>Filters &amp; sort</SheetTitle>
            </SheetHeader>
            <div className="space-y-5 py-4">
              {statusOptions && onStatus && (
                <div className="space-y-2">
                  <Label>Status</Label>
                  <ToggleGroup
                    type="single"
                    value={status}
                    onValueChange={(v) => v && onStatus(v)}
                    className="flex flex-wrap justify-start"
                  >
                    {statusOptions.map((o) => (
                      <ToggleGroupItem key={o.value} value={o.value} className="h-10 px-3">
                        {o.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
              )}
              <div className="space-y-2">
                <Label>Sort by</Label>
                <Select value={sort} onValueChange={onSort}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {sortOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {extras && (
                <div className="space-y-2">
                  <Label>More</Label>
                  <div className="flex flex-wrap items-center gap-2">{extras}</div>
                </div>
              )}
            </div>
            <SheetFooter>
              <SheetClose asChild>
                <Button className="w-full h-11">Done</Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop: single inline row */}
      <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-2">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => onQ(e.target.value)}
            placeholder="Search…"
            className="h-10 bg-card pl-9"
            aria-label="Search"
          />
        </div>
        {statusOptions && onStatus && (
          <Select value={status} onValueChange={onStatus}>
            <SelectTrigger className="h-10 w-[140px] bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              {statusOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={sort} onValueChange={onSort}>
          <SelectTrigger className="h-10 w-[170px] bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            {sortOptions.map((o) => <SelectItem key={o.value} value={o.value}>Sort: {o.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {extras && (
          <div className="col-span-3 flex flex-wrap items-center gap-2">{extras}</div>
        )}
      </div>
    </div>
  );
}

export const ListToolbar = memo(ListToolbarImpl) as typeof ListToolbarImpl;

function BulkBarImpl({
  count, onClear, onDelete, extra,
}: {
  count: number;
  onClear: () => void;
  onDelete: () => void;
  extra?: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label={`${count} selected`}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl items-center justify-between gap-2 rounded-2xl border border-border/60 bg-card/95 px-3 py-2 shadow-lg backdrop-blur paper md:inset-x-auto md:left-1/2 md:-translate-x-1/2"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <span className="text-sm font-medium px-1">{count} selected</span>
      <div className="flex items-center gap-1">
        {extra}
        <Button size="sm" variant="ghost" onClick={onClear} className="h-10">
          <X className="h-4 w-4 mr-1" />Clear
        </Button>
        <Button size="sm" variant="destructive" onClick={onDelete} className="h-10">
          <Trash2 className="h-4 w-4 mr-1" />Delete
        </Button>
      </div>
    </div>
  );
}

export const BulkBar = memo(BulkBarImpl);