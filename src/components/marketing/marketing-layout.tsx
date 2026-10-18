import type { ReactNode } from "react";
import { MarketingNav } from "./marketing-nav";
import { MarketingFooter } from "./marketing-footer";

export function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <MarketingNav />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}

export function MarketingHero({
  eyebrow, title, subtitle, children, backgroundImage,
}: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; children?: ReactNode; backgroundImage?: string }) {
  return (
    <section className="relative overflow-hidden glow-bg">
      {backgroundImage && (
        <>
          <img
            src={backgroundImage}
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-background/90 via-background/70 to-background" />
        </>
      )}
      {!backgroundImage && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-linear-to-b from-primary/10 via-transparent to-transparent" />
      )}
      <div className="relative mx-auto max-w-5xl px-4 py-20 text-center sm:px-6 sm:py-28">
        {eyebrow && (
          <div className="eyebrow mb-5 inline-flex items-center">
            {eyebrow}
          </div>
        )}
        <h1 className="font-serif text-4xl tracking-tight sm:text-6xl">{title}</h1>
        {subtitle && (
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">{subtitle}</p>
        )}
        {children && <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{children}</div>}
      </div>
    </section>
  );
}

export function MarketingPage({
  title, subtitle, children,
}: { title: ReactNode; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <>
      <section className="glow-bg border-b border-border/50">
        <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
          <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">{title}</h1>
          {subtitle && <p className="mt-3 max-w-2xl text-muted-foreground sm:text-lg">{subtitle}</p>}
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">{children}</section>
    </>
  );
}