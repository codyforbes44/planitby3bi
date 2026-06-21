import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getEntitlements, type Entitlements } from "@/lib/billing.functions";

const FREE_FALLBACK: Entitlements = {
  plan: "free", status: "expired", trialEndsAt: null,
  isPremium: false, isTrialing: false, trialDaysLeft: 0,
  seatRole: null, familyId: null,
  gates: {
    grocery: false, ai: false, reminders: false, calendarHistory: false,
    exports: false, unlimitedTasks: false, unlimitedCategories: false,
  },
};

export function useEntitlements() {
  const get = useServerFn(getEntitlements);
  const q = useQuery({
    queryKey: ["entitlements"],
    queryFn: () => get({}),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  return { ent: q.data ?? FREE_FALLBACK, isLoading: q.isLoading };
}