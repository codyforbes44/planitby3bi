import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageShell } from "@/components/page-shell";
import { TaskList } from "@/components/task-list";
import { listAreas } from "@/lib/data.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/area/$slug")({
  head: ({ params }) => ({ meta: [{ title: `${params.slug} — plan.It` }] }),
  errorComponent: ({ error }) => (
    <PageShell title="Category"><p role="alert" className="text-sm text-destructive">{(error as Error).message}</p></PageShell>
  ),
  notFoundComponent: () => (
    <PageShell title="Category not found">
      <p className="text-sm text-muted-foreground">
        This category doesn't exist. Manage your categories from{" "}
        <Link to="/areas" className="underline">Categories</Link>.
      </p>
    </PageShell>
  ),
  component: AreaPage,
});

function AreaPage() {
  const { slug } = Route.useParams();
  const list = useServerFn(listAreas);
  const { data: areas, isLoading } = useQuery({ queryKey: ["areas"], queryFn: () => list({}) });
  if (isLoading) {
    return <PageShell title="…"><div className="h-24 animate-pulse rounded-md bg-muted/50" /></PageShell>;
  }
  const area = areas?.find((a) => a.slug === slug);
  if (!area) throw notFound();
  return (
    <PageShell
      title={area.name}
      action={
        <Button asChild variant="ghost" size="sm">
          <Link to="/areas">Manage</Link>
        </Button>
      }
    >
      <TaskList area={slug} />
    </PageShell>
  );
}