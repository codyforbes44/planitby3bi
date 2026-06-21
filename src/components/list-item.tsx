import { memo, type ReactNode } from "react";
import { MoreVertical } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLongPress } from "@/hooks/use-long-press";

export type ListItemProps = {
  id: string;
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  done?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onSelectChange?: (v: boolean) => void;
  onActivate?: () => void;
  onLongPress?: () => void;
  menu?: ReactNode;
  className?: string;
};

/**
 * Shared list row.
 * - In selectMode the leading slot becomes a checkbox.
 * - Tap on body fires onActivate (toggle done/paid).
 * - Long-press fires onLongPress (usually enters selectMode + selects).
 */
function ListItemImpl({
  leading, title, meta, trailing, done, selectMode, selected,
  onSelectChange, onActivate, onLongPress, menu, className,
}: ListItemProps) {
  const lp = useLongPress(() => onLongPress?.());

  const handleClick = () => {
    if (lp.didFire()) return;
    if (selectMode) onSelectChange?.(!selected);
    else onActivate?.();
  };

  return (
    <div
      role="listitem"
      className={`group flex items-stretch gap-2 ${
        selectMode && selected ? "bg-primary/5" : ""
      } ${className ?? ""}`}
    >
      <button
        type="button"
        onClick={handleClick}
        onPointerDown={lp.onPointerDown}
        onPointerMove={lp.onPointerMove}
        onPointerUp={lp.onPointerUp}
        onPointerLeave={lp.onPointerLeave}
        onPointerCancel={lp.onPointerCancel}
        onContextMenu={(e) => { e.preventDefault(); onLongPress?.(); }}
        className="flex flex-1 items-center gap-3 px-3 py-3 text-left min-h-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
      >
        <span className="shrink-0 flex h-6 w-6 items-center justify-center" aria-hidden={!selectMode}>
          {selectMode ? (
            <Checkbox
              checked={!!selected}
              onCheckedChange={(v) => onSelectChange?.(Boolean(v))}
              onClick={(e) => e.stopPropagation()}
              aria-label="Select"
            />
          ) : (
            leading
          )}
        </span>
        <span className="flex-1 min-w-0">
          <span className={`block text-sm sm:text-base ${done ? "line-through text-muted-foreground" : ""}`}>
            {title}
          </span>
          {meta && (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {meta}
            </span>
          )}
        </span>
        {trailing && <span className="shrink-0 flex items-center gap-2">{trailing}</span>}
      </button>
      {menu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="More actions"
              className="my-1 h-11 w-11 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {menu}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

// Memoized so a single row toggle does not rerender every other row.
// Parent stays cheap as long as it passes stable callbacks (or accepts
// the small per-row diff cost for ones that change).
export const ListItem = memo(ListItemImpl);