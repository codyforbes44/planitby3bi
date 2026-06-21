import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/todo")({
  beforeLoad: () => {
    throw redirect({ to: "/area/$slug", params: { slug: "todo" }, replace: true });
  },
  component: () => null,
});