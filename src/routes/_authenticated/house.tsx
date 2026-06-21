import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { TaskList } from "@/components/task-list";

export const Route = createFileRoute("/_authenticated/house")({
  head: () => ({ meta: [{ title: "House — Atelier" }] }),
  component: () => (
    <PageShell title="House" subtitle="Around the home.">
      <TaskList area="house" />
    </PageShell>
  ),
});