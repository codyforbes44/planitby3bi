import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { TaskList } from "@/components/task-list";

export const Route = createFileRoute("/_authenticated/todo")({
  head: () => ({ meta: [{ title: "To-do — Atelier" }] }),
  component: () => (
    <PageShell title="To-do" subtitle="Loose ends, errands, and follow-ups.">
      <TaskList area="todo" />
    </PageShell>
  ),
});