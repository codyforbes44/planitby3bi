import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { acceptFamilyInvitation, lookupInvitation } from "@/lib/family.functions";

export const Route = createFileRoute("/_authenticated/invite/$token")({
  head: () => ({ meta: [{ title: "Family invitation — plan.It" }] }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const lookup = useServerFn(lookupInvitation);
  const accept = useServerFn(acceptFamilyInvitation);

  const { data, isLoading, error } = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => lookup({ data: { token } }),
  });

  const acceptMut = useMutation({
    mutationFn: () => accept({ data: { token } }),
    onSuccess: () => {
      toast.success("Joined family — premium features unlocked");
      qc.invalidateQueries({ queryKey: ["entitlements"] });
      qc.invalidateQueries({ queryKey: ["family-overview"] });
      navigate({ to: "/today" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto w-full max-w-md px-4 pt-16">
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Users className="h-6 w-6" />
        </div>
        <h1 className="font-serif text-2xl">Family invitation</h1>

        {isLoading ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
        ) : error || !data ? (
          <p className="mt-4 text-sm text-destructive">This invitation is invalid or no longer exists.</p>
        ) : data.acceptedAt ? (
          <p className="mt-4 text-sm text-muted-foreground">This invitation has already been used.</p>
        ) : new Date(data.expiresAt) < new Date() ? (
          <p className="mt-4 text-sm text-destructive">This invitation has expired.</p>
        ) : (
          <>
            <p className="mt-4 text-sm text-muted-foreground">
              You've been invited to join <strong>{data.familyName}</strong> on plan.It.
              Accept to unlock Pro features through this family seat.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Make sure you're signed in as <strong>{data.email}</strong>.
            </p>
            <button
              type="button"
              onClick={() => acceptMut.mutate()}
              disabled={acceptMut.isPending}
              className="mt-6 w-full rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {acceptMut.isPending ? "Accepting…" : "Accept invitation"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
