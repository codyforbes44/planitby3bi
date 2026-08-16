import { cn } from "@/lib/utils";
import { resolveLook } from "@/lib/assistant-looks";
import type { AvatarState } from "@/components/assistant-avatar";

/**
 * Immersive fullscreen backdrop for a voice session. The selected "Look" is
 * rendered as a full-bleed background image with state-reactive motion.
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
    </div>
  );
}
