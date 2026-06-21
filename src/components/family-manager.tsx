import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Mail, UserMinus, X } from "lucide-react";
import { toast } from "sonner";
import {
  getFamilyOverview,
  ensureFamily,
  inviteFamilyMember,
  revokeFamilyInvitation,
  removeFamilyMember,
  leaveFamily,
} from "@/lib/family.functions";

export function FamilyManager() {
  const qc = useQueryClient();
  const getOverview = useServerFn(getFamilyOverview);
  const ensure = useServerFn(ensureFamily);
  const invite = useServerFn(inviteFamilyMember);
  const revoke = useServerFn(revokeFamilyInvitation);
  const remove = useServerFn(removeFamilyMember);
  const leave = useServerFn(leaveFamily);

  const { data, isLoading } = useQuery({
    queryKey: ["family-overview"],
    queryFn: () => getOverview({}),
  });

  const [email, setEmail] = useState("");

  const inviteMut = useMutation({
    mutationFn: async (em: string) => {
      await ensure({});
      return invite({ data: { email: em } });
    },
    onSuccess: () => {
      toast.success("Invitation created");
      setEmail("");
      qc.invalidateQueries({ queryKey: ["family-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => revoke({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["family-overview"] }),
  });
  const removeMut = useMutation({
    mutationFn: (userId: string) => remove({ data: { userId } }),
    onSuccess: () => {
      toast.success("Member removed");
      qc.invalidateQueries({ queryKey: ["family-overview"] });
      qc.invalidateQueries({ queryKey: ["entitlements"] });
    },
  });
  const leaveMut = useMutation({
    mutationFn: () => leave({}),
    onSuccess: () => {
      toast.success("You left the family");
      qc.invalidateQueries({ queryKey: ["family-overview"] });
      qc.invalidateQueries({ queryKey: ["entitlements"] });
    },
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading family…</p>;
  }

  // Member view
  if (data?.role === "member") {
    return (
      <div>
        <p className="text-sm text-muted-foreground">
          You're a member of <strong>{data.family?.name ?? "a family"}</strong>. Premium features are unlocked through this seat.
        </p>
        <button
          type="button"
          onClick={() => {
            if (confirm("Leave this family? You'll lose premium access.")) leaveMut.mutate();
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Leave family
        </button>
      </div>
    );
  }

  const seatLimit = data?.family?.seat_limit ?? 5;
  const seatsUsed = data?.seatsUsed ?? 1;
  const pending = (data?.invitations ?? []).filter((i) => !i.accepted_at && new Date(i.expires_at) > new Date());
  const seatsRemaining = Math.max(0, seatLimit - seatsUsed - pending.length);

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="font-serif text-xl">{data?.family?.name ?? "My Family"}</div>
          <div className="text-xs text-muted-foreground">
            {seatsUsed} of {seatLimit} seats used · {pending.length} pending · {seatsRemaining} available
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!email.trim()) return;
          if (seatsRemaining <= 0) {
            toast.error("Seat limit reached");
            return;
          }
          inviteMut.mutate(email.trim());
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <Mail className="h-4 w-4 text-muted-foreground" />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="family@example.com"
          className="flex-1 min-w-[200px] rounded-md border border-border bg-background px-3 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={inviteMut.isPending || seatsRemaining <= 0}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {inviteMut.isPending ? "Inviting…" : "Send invite"}
        </button>
      </form>

      {(data?.members?.length ?? 0) > 0 && (
        <div>
          <h3 className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Seats</h3>
          <ul className="divide-y divide-border rounded-md border border-border">
            {data!.members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between px-3 py-2 text-sm">
                <div>
                  <div>{m.email ?? m.user_id.slice(0, 8)}</div>
                  <div className="text-xs text-muted-foreground capitalize">{m.seat_role}</div>
                </div>
                {m.seat_role === "member" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Remove ${m.email ?? "this member"}?`)) removeMut.mutate(m.user_id);
                    }}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Remove member"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pending.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Pending invitations</h3>
          <ul className="divide-y divide-border rounded-md border border-border">
            {pending.map((i) => {
              const link = `${typeof window !== "undefined" ? window.location.origin : ""}/invite/${i.token}`;
              return (
                <li key={i.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{i.email}</div>
                    <div className="text-xs text-muted-foreground">
                      Expires {new Date(i.expires_at).toLocaleDateString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(link);
                      toast.success("Invite link copied");
                    }}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Copy invite link"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => revokeMut.mutate(i.id)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Revoke invitation"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
