import { Fragment } from "react";
import { Check, Minus } from "lucide-react";
import { PLAN_COMPARISON, PLANS, type PlanCellValue, type PlanId } from "@/lib/plans";

function Cell({ v }: { v: PlanCellValue }) {
  if (v === true) return <Check className="mx-auto h-4 w-4 text-primary" aria-label="Included" />;
  if (v === false) return <Minus className="mx-auto h-4 w-4 text-muted-foreground/50" aria-label="Not included" />;
  return <span className="text-sm">{v}</span>;
}

export function PlanComparison({ highlight = "pro" as PlanId }: { highlight?: PlanId }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="w-[40%] px-5 py-4 text-left font-medium text-muted-foreground">Compare plans</th>
            {PLANS.map((p) => (
              <th
                key={p.id}
                className={`px-4 py-4 text-center font-serif text-lg ${
                  p.id === highlight ? "bg-primary/5 text-foreground" : "text-foreground"
                }`}
              >
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLAN_COMPARISON.map((group) => (
            <Fragment key={group.title}>
              <tr className="border-b border-border bg-muted/30">
                <td colSpan={1 + PLANS.length} className="px-5 py-2 text-xs uppercase tracking-widest text-muted-foreground">
                  {group.title}
                </td>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.label} className="border-b border-border/60 last:border-b-0">
                  <td className="px-5 py-3 text-foreground">{row.label}</td>
                  {PLANS.map((p) => (
                    <td
                      key={p.id}
                      className={`px-4 py-3 text-center ${p.id === highlight ? "bg-primary/5" : ""}`}
                    >
                      <Cell v={row.values[p.id]} />
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
