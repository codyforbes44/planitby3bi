import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertTriangle, X } from "lucide-react";
import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { toast } from "sonner";

type Retry = {
  id: string;
  to_number: string;
  contact_name: string | null;
  attempts: number;
  max_attempts: number;
  next_attempt_at: string;
  last_error: string | null;
};

/** Shows outbound calls that failed preflight and are auto-retrying. */
export function OutboundRetryBanner() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["outbound-call-retries"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("outbound_call_retries")
        .select("id, to_number, contact_name, attempts, max_attempts, next_attempt_at, last_error")
        .eq("status", "pending")
        .order("next_attempt_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Retry[];
    },
  });

  if (!data?.length) return null;

  const cancel = async (id: string) => {
    const { error } = await supabase
      .from("outbound_call_retries")
      .update({ status: "cancelled", resolved_at: new Date().toISOString() })
      .eq("id", id);
    if (error) toast.error("Couldn't stop the retries");
    else {
      toast.success("Retries stopped");
      qc.invalidateQueries({ queryKey: ["outbound-call-retries"] });
    }
  };

  return (
    <div className="mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          {data.length} outbound call{data.length > 1 ? "s" : ""} waiting to retry
        </span>
      </div>
      <ul className="mt-2 space-y-2">
        {data.map((r) => (
          <li key={r.id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate">
                {r.contact_name ?? r.to_number}
                <span className="text-muted-foreground"> · {r.to_number}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                attempt {r.attempts}/{r.max_attempts} · next in{" "}
                {formatDistanceToNowStrict(parseISO(r.next_attempt_at))}
                {r.last_error ? ` · ${r.last_error}` : ""}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 self-start gap-1"
              onClick={() => cancel(r.id)}
            >
              <X className="h-3.5 w-3.5" />Stop
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
