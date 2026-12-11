import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DEV_MODE_PATHS, useApiWidget } from "../store/apiWidget";
import { useDemoStore } from "../store/demoStore";
import { SCENE_ORDER, steps } from "./steps";

/* How far the current scene has gone. The index belongs to a path, so a new
   scene starts from its first step without resetting state in an effect. */
type Progress = { pathname: string; index: number };

export function useDirector() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [progress, setProgress] = useState<Progress>({ pathname, index: 0 });
  // The key handler reads the ref, so two quick presses never run one step twice.
  const progressRef = useRef(progress);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const advance = (next: Progress) => {
      progressRef.current = next;
      setProgress(next);
    };

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && ["INPUT", "TEXTAREA"].includes(target.tagName);
      // Browser shortcuts (Ctrl+R, Ctrl+D) keep their meaning.
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === " ") {
        // A focused control (pause, a chip, a card button) takes the space
        // bar itself, as everywhere else: no director step behind its back
        if (target instanceof Element && target.closest("button, a[href], [role='button'], [role='switch'], [role^='menuitem']")) return;
        e.preventDefault();
        const current = progressRef.current;
        const index = current.pathname === pathname ? current.index : 0;
        const step = steps[pathname]?.[index];
        if (!step) return;
        step.run(navigate);
        advance({ pathname, index: index + 1 });
      }

      if (e.key === "r" || e.key === "R") {
        useDemoStore.getState().reset();
        advance({ pathname: SCENE_ORDER[0], index: 0 });
        navigate(SCENE_ORDER[0]);
      }

      if (e.key === "d" || e.key === "D") setHint((on) => !on);

      // A shows or hides developer mode, on the steps that have it
      if ((e.key === "a" || e.key === "A") && DEV_MODE_PATHS.includes(pathname)) useApiWidget.getState().toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, navigate]);

  const sceneSteps = steps[pathname] ?? [];
  const index = progress.pathname === pathname ? progress.index : 0;
  return {
    // Off by default so a recording never shows it; D toggles it in any build.
    hint,
    next: sceneSteps[index]?.label ?? null,
    position: `${Math.min(index, sceneSteps.length)}/${sceneSteps.length}`,
  };
}
