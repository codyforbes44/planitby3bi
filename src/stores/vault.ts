import { create } from "zustand";

type VaultState = {
  unlocked: boolean;
  unlock: () => void;
  lock: () => void;
};

/**
 * Session-only flag: vault contents are integrated into reads only while
 * the user is on /vault AND `unlocked === true`. The /vault route flips
 * this to `true` on mount (after PIN check) and back to `false` on unmount.
 */
export const useVault = create<VaultState>((set) => ({
  unlocked: false,
  unlock: () => set({ unlocked: true }),
  lock: () => set({ unlocked: false }),
}));