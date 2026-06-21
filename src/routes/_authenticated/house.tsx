import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy URL — categories are now user-managed under /area/$slug. */
export const Route = createFileRoute("/_authenticated/house")({
  beforeLoad: () => {
    throw redirect({ to: "/area/$slug", params: { slug: "house" }, replace: true });
  },
  component: () => null,
});