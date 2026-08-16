import { cn } from "@/lib/utils";
import { resolveLook, type AssistantLookId } from "@/lib/assistant-looks";

export type AvatarState = "idle" | "connecting" | "listening" | "thinking" | "speaking";

const ACCENT_RING: Record<string, string> = {
  primary: "border-primary/40",
  accent: "border-accent/60",
  secondary: "border-secondary/60",
};
const ACCENT_GLOW: Record<string, string> = {
  primary: "bg-primary/25",
  accent: "bg-accent/30",
  secondary: "bg-secondary/30",
};
const ACCENT_BAR: Record<string, string> = {
  primary: "bg-primary",
  accent: "bg-accent-foreground",
  secondary: "bg-secondary-foreground",
};

/**
 * Animated assistant avatar. Reacts to the live conversation state:
 * idle (soft breathing), listening (expanding halo), thinking (orbiting dot),
 * speaking (waveform bars).
 */
export function AssistantAvatar({
  look,
  state = "idle",
  size = 56,
  className,
}: {
  look?: AssistantLookId | string | null;
  state?: AvatarState;
  size?: number;
  className?: string;
}) {
  const l = resolveLook(look);
  const ring = ACCENT_RING[l.accent];
  const glow = ACCENT_GLOW[l.accent];
  const bar = ACCENT_BAR[l.accent];
  const label =
    state === "speaking"
      ? "Assistant speaking"
      : state === "listening"
        ? "Assistant listening"
        : state === "thinking"
          ? "Assistant thinking"
          : state === "connecting"
            ? "Assistant connecting"
            : "Assistant idle";

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${l.name}: ${label}`}
    >
      {(state === "listening" || state === "connecting") && (
        <>
          <span className={cn("absolute inset-0 rounded-full animate-ping", glow)} />
          <span className={cn("absolute -inset-1 rounded-full border animate-pulse", ring)} />
        </>
      )}
      {state === "speaking" && (
        <span className={cn("absolute -inset-1.5 rounded-full blur-md animate-pulse", glow)} />
      )}
      {state === "thinking" && (
        <span className="absolute -inset-1 animate-spin rounded-full [animation-duration:2.4s]">
          <span
            className={cn("absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full", bar)}
          />
        </span>
      )}

      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-full border bg-muted transition-transform duration-500",
          ring,
          state === "idle" && "animate-[pulse_4s_ease-in-out_infinite]",
          state === "speaking" && "scale-105",
        )}
      >
        <img
          src={l.image}
          alt=""
          loading="lazy"
          width={512}
          height={512}
          className="h-full w-full object-cover"
        />
      </div>

      {state === "speaking" && (
        <div className="absolute -bottom-1 left-1/2 flex -translate-x-1/2 items-end gap-[2px]">
          {[0, 120, 240, 60].map((delay, i) => (
            <span
              key={i}
              className={cn("w-[3px] rounded-full animate-bounce", bar)}
              style={{
                height: 6 + (i % 3) * 4,
                animationDelay: `${delay}ms`,
                animationDuration: "700ms",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
