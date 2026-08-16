import { cn } from "@/lib/utils";
import { LOOKS, type Look } from "./looks";

type Props = {
  value: string;
  onChange: (id: string) => void;
  /** Voice changes only apply to a new session. */
  locked?: boolean;
};

export function LooksPicker({ value, onChange, locked }: Props) {
  return (
    <div className="px-3 py-3">
      <p className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
        Choose a look{locked ? " \u2014 applies to your next call" : ""}
      </p>
      <ul className="grid grid-cols-3 gap-2">
        {LOOKS.map((look: Look) => {
          const active = look.id === value;
          return (
            <li key={look.id}>
              <button
                type="button"
                onClick={() => onChange(look.id)}
                aria-pressed={active}
                className={cn(
                  "group w-full rounded-xl border p-1 text-center transition",
                  active ? "border-primary bg-primary/5" : "border-border/60 hover:border-primary/50",
                )}
                title={`${look.name} \u2014 ${look.blurb}`}
              >
                <img
                  src={look.frames.closed}
                  alt={`${look.name}, ${look.role}`}
                  className="aspect-square w-full rounded-lg object-cover"
                  loading="lazy"
                  draggable={false}
                />
                <span className="mt-1 block truncate text-[11px] font-medium">{look.name}</span>
                <span className="block truncate text-[9px] text-muted-foreground">{look.role}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}