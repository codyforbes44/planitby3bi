import { cn } from "@/lib/utils";
import { resolveLook } from "@/lib/assistant-looks";
import type { AvatarState } from "@/components/assistant-avatar";

const ACCENT_WASH: Record<string, string> = {
  primary: "from-primary/25",
  accent: "from-accent/30",
  secondary: "from-secondary/30",
};

/**
 * Immersive fullscreen backdrop for a voice session. The selected "Look" is
 * rendered as a full-bleed background image with layered scrims so foreground
 * text stays readable, plus subtle state-reactive motion.
 */
export function LookBackdrop({
  look,
  state = "idle",
  className,
}: {
  look?: string | null;
  state?: AvatarState;
  className?: string;
}) {
  const l = resolveLook(look);
  const wash = ACCENT_WASH[l.accent] ?? ACCENT_WASH.primary;

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden>
      <img
        src={l.image}
        alt=""
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-transform duration-[3000ms] ease-out will-change-transform",
          state === "speaking" ? "scale-110" : state === "listening" ? "scale-105" : "scale-100",
          state === "idle" && "animate-[pulse_9s_ease-in-out_infinite]",
        )}
      />
      {/* Readability scrims: keep copy legible over any uploaded image. */}
      <div className="absolute inset-0 bg-background/72 backdrop-blur-[2px]" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/92 via-background/55 to-background/95" />
      <div className={cn("absolute inset-0 bg-gradient-to-t to-transparent opacity-70", wash)} />
      {state === "thinking" && (
        <div className="absolute inset-0 animate-pulse bg-background/20 [animation-duration:1.8s]" />
      )}
    </div>
  );
}
