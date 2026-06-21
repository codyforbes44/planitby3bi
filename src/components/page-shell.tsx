import { ReactNode } from "react";

export function PageShell({
  title, subtitle, action, children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 pb-24 sm:px-6 sm:py-8 md:pb-10">
      <header className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border/60 pb-4 sm:mb-7 sm:items-end sm:pb-5">
        <div className="min-w-0">
          <h1 className="truncate font-serif text-2xl tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 hidden text-sm text-muted-foreground sm:block">{subtitle}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </div>
  );
}