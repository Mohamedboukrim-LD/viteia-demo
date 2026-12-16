import { create } from "zustand";

/* Whether the "Behind the portal" window is open and where it is. Kept apart
   from the demo state: a reset (R) keeps it, so a take starts with the window
   where the presenter left it. `pos` null: the default corner. */
/* Developer mode belongs to the steps where the portal talks to the labs:
   2 Book and 3 Test */
export const DEV_MODE_PATHS = ["/request", "/twin"];

export type Pos = { x: number; y: number };

export const useApiWidget = create<{
  open: boolean;
  pos: Pos | null;
  toggle: () => void;
  close: () => void;
  moveTo: (pos: Pos | null) => void;
}>((set) => ({
  open: false,
  pos: null,
  toggle: () => set((s) => ({ open: !s.open })),
  close: () => set({ open: false }),
  moveTo: (pos) => set({ pos }),
}));
