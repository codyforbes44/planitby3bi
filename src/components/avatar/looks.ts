import avaClosed from "@/assets/avatars/ava-closed.jpg";
import avaMid from "@/assets/avatars/ava-mid.jpg";
import avaOpen from "@/assets/avatars/ava-open.jpg";
import marcusClosed from "@/assets/avatars/marcus-closed.jpg";
import marcusMid from "@/assets/avatars/marcus-mid.jpg";
import marcusOpen from "@/assets/avatars/marcus-open.jpg";
import elenaClosed from "@/assets/avatars/elena-closed.jpg";
import elenaMid from "@/assets/avatars/elena-mid.jpg";
import elenaOpen from "@/assets/avatars/elena-open.jpg";
import theoClosed from "@/assets/avatars/theo-closed.jpg";
import theoMid from "@/assets/avatars/theo-mid.jpg";
import theoOpen from "@/assets/avatars/theo-open.jpg";
import niaClosed from "@/assets/avatars/nia-closed.jpg";
import niaMid from "@/assets/avatars/nia-mid.jpg";
import niaOpen from "@/assets/avatars/nia-open.jpg";

/**
 * Selectable assistant "Looks". Each look pairs a photoreal portrait set
 * (closed / mid / open mouth frames used for audio-reactive lip-sync) with an
 * ElevenLabs voice and a short personality override.
 */
export type Look = {
  id: string;
  name: string;
  role: string;
  blurb: string;
  /** ElevenLabs voice id used as a TTS override for the session. */
  voiceId: string;
  /** Appended to the agent prompt so tone matches the face. */
  persona: string;
  frames: { closed: string; mid: string; open: string };
};

export const LOOKS: Look[] = [
  {
    id: "ava",
    name: "Ava",
    role: "Executive assistant",
    blurb: "Crisp, briefing-style. Leads with what matters today.",
    voiceId: "EXAVITQu4vr4xnSDxMaL",
    persona:
      "You are Ava, a poised executive assistant. Speak in short, confident briefings. Lead with the single most important item, then offer the next step.",
    frames: { closed: avaClosed, mid: avaMid, open: avaOpen },
  },
  {
    id: "marcus",
    name: "Marcus",
    role: "Operations manager",
    blurb: "Steady and direct. Great for clearing a backlog.",
    voiceId: "nPczCjzI2devNBz1zQrb",
    persona:
      "You are Marcus, a calm operations manager. Be direct and practical, batch related work together, and confirm each change you make out loud.",
    frames: { closed: marcusClosed, mid: marcusMid, open: marcusOpen },
  },
  {
    id: "elena",
    name: "Elena",
    role: "Planner",
    blurb: "Warm and unhurried. Good for thinking out loud.",
    voiceId: "XrExE9yKIg1WjnnlVkGX",
    persona:
      "You are Elena, a warm, unhurried planner. Ask one clarifying question when a request is ambiguous, and summarise gently before acting.",
    frames: { closed: elenaClosed, mid: elenaMid, open: elenaOpen },
  },
  {
    id: "theo",
    name: "Theo",
    role: "Financial analyst",
    blurb: "Precise with numbers, bills and reimbursements.",
    voiceId: "onwK4e9ZLuTAKqWW03F9",
    persona:
      "You are Theo, a precise financial analyst. Always state amounts, due dates and reimbursement status explicitly, and flag anything overdue first.",
    frames: { closed: theoClosed, mid: theoMid, open: theoOpen },
  },
  {
    id: "nia",
    name: "Nia",
    role: "Momentum coach",
    blurb: "Upbeat and energising. Nudges you to finish things.",
    voiceId: "cgSgspJ2msm6clMCkdW9",
    persona:
      "You are Nia, an upbeat momentum coach. Keep energy high, celebrate completed items briefly, and always end with one concrete next action.",
    frames: { closed: niaClosed, mid: niaMid, open: niaOpen },
  },
];

export const DEFAULT_LOOK_ID = "ava";
const STORAGE_KEY = "planit.assistant.look";

export function getLook(id: string | null | undefined): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS[0];
}

export function readStoredLookId(): string {
  if (typeof window === "undefined") return DEFAULT_LOOK_ID;
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_LOOK_ID;
  } catch {
    return DEFAULT_LOOK_ID;
  }
}

export function storeLookId(id: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* ignore private-mode failures */
  }
}