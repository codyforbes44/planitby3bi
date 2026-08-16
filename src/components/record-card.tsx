/**
 * Mobile-first record card.
 *
 * Admin data is dense and tabular, which does not survive a 390px viewport —
 * a table there either scrolls sideways or clips. These primitives render the
 * same rows as stacked cards on phones while the table stays for `sm:` and up.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function RecordCards({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("space-y-2 sm:hidden", className)}>{children}</ul>;
}

export function RecordCard({
  title,
  meta,
  badges,
  children,
  actions,
  onClick,
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  badges?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <div className="break-words text-sm font-medium leading-snug">{title}</div>
          {meta && <div className="mt-0.5 text-xs text-muted-foreground">{meta}</div>}
        </div>
        {badges && <div className="flex shrink-0 flex-wrap justify-end gap-1">{badges}</div>}
      </div>
      {children && <dl className="mt-2 grid grid-cols-2 gap-2">{children}</dl>}
      {actions && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-2">{actions}</div>
      )}
    </>
  );

  return (
    <li className={cn("rounded-xl border border-border bg-card/60 p-3", className)}>
      {onClick ? (
        <button type="button" onClick={onClick} className="w-full text-left">
          {body}
        </button>
      ) : (
        body
      )}
    </li>
  );
}

export function RecordField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm">{children}</dd>
    </div>
  );
}

/** Table wrapper that hides on phones in favour of <RecordCards />. */
export function RecordTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("hidden overflow-x-auto rounded-xl border border-border sm:block", className)}>
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}

export function RecordEmpty({ loading, empty }: { loading?: boolean; empty: string }) {
  return (
    <li className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground sm:hidden">
      {loading ? "Loading…" : empty}
    </li>
  );
}
