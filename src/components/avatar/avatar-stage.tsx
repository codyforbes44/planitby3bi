import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Look } from "./looks";

type Props = {
  look: Look;
  /** true while the agent is producing audio */
  speaking: boolean;
  connected: boolean;
  /** Live output spectrum from the ElevenLabs conversation hook. */
  getFrequency?: () => Uint8Array | undefined;
  className?: string;
};

/**
 * Audio-reactive portrait. Three mouth frames are stacked and cross-faded from
 * the agent's live output spectrum, which reads as lip-sync without needing
 * phoneme data. Frames are mutated through refs so the animation never
 * re-renders React.
 */
export function AvatarStage({ look, speaking, connected, getFrequency, className }: Props) {
  const midRef = useRef<HTMLImageElement | null>(null);
  const openRef = useRef<HTMLImageElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let level = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      let target = 0;
      if (speaking) {
        const data = (() => {
          try {
            return getFrequency?.();
          } catch {
            return undefined;
          }
        })();
        if (data && data.length) {
          // Voice energy sits in the low/mid bins; ignore the hiss up top.
          const end = Math.max(4, Math.floor(data.length * 0.35));
          let sum = 0;
          for (let i = 0; i < end; i++) sum += data[i];
          target = Math.min(1, sum / end / 110);
        } else {
          // No spectrum available (e.g. text mode) — fall back to a gentle idle
          // talking motion so the portrait still feels alive.
          target = 0.35 + 0.35 * Math.abs(Math.sin(Date.now() / 140));
        }
      }
      level += (target - level) * 0.35;
      const mid = Math.min(1, level * 2.2);
      const open = Math.max(0, (level - 0.42) / 0.58);
      if (midRef.current) midRef.current.style.opacity = String(mid);
      if (openRef.current) openRef.current.style.opacity = String(open);
      if (glowRef.current) glowRef.current.style.opacity = String(connected ? 0.25 + level * 0.6 : 0);
      if (wrapRef.current) {
        const breathe = connected ? 1 + Math.sin(Date.now() / 1800) * 0.006 : 1;
        wrapRef.current.style.transform = `scale(${breathe + level * 0.012})`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speaking, connected, getFrequency]);

  return (
    <div className={cn("relative isolate mx-auto aspect-square w-full max-w-[220px]", className)}>
      <div
        ref={glowRef}
        className="pointer-events-none absolute -inset-2 rounded-full bg-primary/40 blur-2xl transition-opacity"
        style={{ opacity: 0 }}
        aria-hidden
      />
      <div
        ref={wrapRef}
        className="relative h-full w-full overflow-hidden rounded-full border border-border/60 shadow-lg will-change-transform"
      >
        <img
          src={look.frames.closed}
          alt={`${look.name}, ${look.role}`}
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
        <img
          ref={midRef}
          src={look.frames.mid}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: 0 }}
          draggable={false}
        />
        <img
          ref={openRef}
          src={look.frames.open}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: 0 }}
          draggable={false}
        />
      </div>
    </div>
  );
}