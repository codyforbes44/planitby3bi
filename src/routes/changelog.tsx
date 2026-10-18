import { createFileRoute } from "@tanstack/react-router";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { pageMeta } from "@/lib/seo";
import { CHANGELOG } from "@/content/changelog";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/changelog")({
  head: () =>
    pageMeta({
      title: "Changelog — plan.It",
      description: "See the latest plan.It updates, new features, fixes, and improvements as they ship.",
      path: "/changelog",
    }),
  component: Changelog,
});

function Changelog() {
  return (
    <MarketingLayout>
      <MarketingPage
        title="Changelog"
        subtitle="What's new, and what's coming. Subscribe via RSS."
      >
        <p className="mb-8 text-sm text-muted-foreground">
          <a
            href="/changelog.xml"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Subscribe to the RSS feed
          </a>
        </p>
        <ol className="space-y-10 border-l border-border/60 pl-6">
          {CHANGELOG.map((e) => (
            <li key={e.version} id={`v${e.version}`} className="relative scroll-mt-24">
              <span className="absolute -left-[31px] mt-1.5 h-3 w-3 rounded-full border-2 border-primary bg-background" />
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
                <span>{e.date} · v{e.version}</span>
                <Badge variant="outline" className="text-[10px]">
                  {e.tag}
                </Badge>
              </div>
              <h2 className="mt-1 font-serif text-2xl">{e.title}</h2>
              <ul className="mt-3 space-y-1.5 text-sm">
                {e.items.map((it) => (
                  <li key={it} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </MarketingPage>
    </MarketingLayout>
  );
}