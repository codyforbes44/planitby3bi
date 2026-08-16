import atlas from "@/assets/looks/atlas.png";
import juniper from "@/assets/looks/juniper.png";
import orion from "@/assets/looks/orion.png";
import aurora from "@/assets/looks/aurora.png";

export type AssistantLookId = "atlas" | "juniper" | "orion" | "aurora";

export type AssistantLook = {
  id: AssistantLookId;
  name: string;
  tagline: string;
  image: string;
  /** Semantic token family used for rings/glow so theming stays intact. */
  accent: "primary" | "accent" | "secondary";
};

export const ASSISTANT_LOOKS: AssistantLook[] = [
  {
    id: "atlas",
    name: "Atlas",
    tagline: "Warm, steady, executive-assistant calm",
    image: atlas,
    accent: "primary",
  },
  {
    id: "juniper",
    name: "Juniper",
    tagline: "Editorial line-art poise",
    image: juniper,
    accent: "secondary",
  },
  {
    id: "orion",
    name: "Orion",
    tagline: "Sharp, technical, detail-first",
    image: orion,
    accent: "accent",
  },
  {
    id: "aurora",
    name: "Aurora",
    tagline: "Abstract orb — no face, pure signal",
    image: aurora,
    accent: "primary",
  },
];

export const DEFAULT_LOOK: AssistantLookId = "atlas";

/**
 * User-uploaded looks. Registered at runtime (after the profile/looks query
 * resolves) so resolveLook()/matchLook() can see them everywhere, including
 * inside AssistantAvatar.
 */
export type CustomLook = {
  id: string;
  name: string;
  tagline: string;
  image: string;
  accent: AssistantLook["accent"];
  custom: true;
};

let customLooks: CustomLook[] = [];

export function registerCustomLooks(looks: CustomLook[]) {
  customLooks = looks;
}

export function getCustomLooks(): CustomLook[] {
  return customLooks;
}

export type AnyLook = Omit<AssistantLook, "id"> & { id: string; custom?: boolean };

export function allLooks(): AnyLook[] {
  return [...ASSISTANT_LOOKS, ...customLooks];
}

export function resolveLook(id?: string | null): AnyLook {
  return allLooks().find((l) => l.id === id) ?? ASSISTANT_LOOKS[0];
}

/** Fuzzy match spoken input ("switch to Juniper", "the orb") to a look. */
export function matchLook(input: string): AnyLook | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  const pool = allLooks();
  const byId = pool.find((l) => l.id === q || l.name.toLowerCase() === q);
  if (byId) return byId;
  const partial = pool.find((l) => q.includes(l.id) || q.includes(l.name.toLowerCase()));
  if (partial) return partial;
  if (/orb|abstract|no face/.test(q)) return ASSISTANT_LOOKS.find((l) => l.id === "aurora") ?? null;
  return null;
}

/** Short spoken readback confirming a look change. */
export function lookReadback(look: AnyLook): string {
  return `Your assistant look is now ${look.name} — ${look.tagline}.`;
}
