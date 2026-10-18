import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { GroceryList } from "@/components/grocery-list";

export const Route = createFileRoute("/_authenticated/grocery")({
  head: () => ({
    meta: [
      { title: "Grocery — plan.It" },
      { name: "description", content: "Smart Grocery list grouped by store sections." },
    ],
  }),
  errorComponent: ({ error }) => (
    <PageShell title="Grocery"><p role="alert" className="text-sm text-destructive">{(error as Error).message}</p></PageShell>
  ),
  component: () => (
    <PageShell title="Grocery" subtitle="What to grab on the next run.">
      <GroceryList />
    </PageShell>
  ),
});