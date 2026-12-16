import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

export type Spot = { x: number; y: number };

/* A floating panel the user can move inside its host: drag it by a handle,
   nudge it with the arrow keys (Shift for bigger steps), double click the
   handle to send it back. `pos` is null while the panel sits where its CSS
   puts it; once moved, it is placed by left and top in the host. While a
   drag lasts the panel carries the class "is-dragging". */
export function useMovable<T extends HTMLElement>(host: RefObject<HTMLElement | null>) {
  const ref = useRef<T>(null);
  const [pos, setPos] = useState<Spot | null>(null);

  const place = (x: number, y: number) => {
    const el = ref.current;
    const box = host.current;
    if (!el || !box) return;
    const h = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.round(Math.min(Math.max(x, 12), h.width - r.width - 12)),
      y: Math.round(Math.min(Math.max(y, 12), h.height - r.height - 12)),
    });
  };

  const grab = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const el = ref.current;
    const box = host.current;
    if (!el || !box) return;
    const h = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    el.classList.add("is-dragging");
    const move = (ev: PointerEvent) => place(ev.clientX - dx - h.left, ev.clientY - dy - h.top);
    const up = () => {
      el.classList.remove("is-dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const nudge = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 48 : 16;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    const el = ref.current;
    const box = host.current;
    if (!d || !el || !box) return;
    e.preventDefault();
    const h = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    place(r.left - h.left + d[0], r.top - h.top + d[1]);
  };

  const reset = () => setPos(null);

  // Props for the handle (the panel's header)
  const handle = { onPointerDown: grab, onKeyDown: nudge, onDoubleClick: reset };

  return { ref, pos, handle, reset };
}
