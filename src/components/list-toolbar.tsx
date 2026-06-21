import { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Search, X, Trash2 } from "lucide-react";

export type SortOption = { value: string; label: string };

export function ListToolbar({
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
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="relative flex-1 min-w-[160px]">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input value={q} onChange={(e) => onQ(e.target.value)} placeholder="Search…" className="pl-7 bg-card h-9" />
      </div>
      {statusOptions && onStatus && (
        <Select value={status} onValueChange={onStatus}>
          <SelectTrigger className="w-[140px] h-9 bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            {statusOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      <Select value={sort} onValueChange={onSort}>
        <SelectTrigger className="w-[170px] h-9 bg-card"><SelectValue /></SelectTrigger>
        <SelectContent>
          {sortOptions.map((o) => <SelectItem key={o.value} value={o.value}>Sort: {o.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {extras}
    </div>
  );
}

export function BulkBar({ count, onClear, onDelete }: { count: number; onClear: () => void; onDelete: () => void }) {
  if (count === 0) return null;
  return (
    <div className="sticky bottom-3 z-20 mt-3 flex items-center justify-between gap-3 rounded-full border border-border/60 bg-card/95 px-4 py-2 shadow-lg paper">
      <span className="text-sm">{count} selected</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onClear}><X className="h-4 w-4 mr-1" />Clear</Button>
        <Button size="sm" variant="destructive" onClick={onDelete}>
          <Trash2 className="h-4 w-4 mr-1" />Delete
        </Button>
      </div>
    </div>
  );
}