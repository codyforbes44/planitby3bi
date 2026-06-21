import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { TaskList } from "@/components/task-list";

export const Route = createFileRoute("/_authenticated/business")({
  head: () => ({ meta: [{ title: "Business — Atelier" }] }),
  component: () => (
    <PageShell title="Business" subtitle="What moves the work forward.">
      <TaskList area="business" />
    </PageShell>
  ),
});