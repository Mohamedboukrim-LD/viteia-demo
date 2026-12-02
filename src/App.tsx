import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useDirector } from "./director/useDirector";
import { Catalog } from "./scenes/Catalog";
import { Request } from "./scenes/Request";
import { Twin } from "./scenes/Twin";
import { Results } from "./scenes/Results";
import { useDemoStore } from "./store/demoStore";

const SCENE_TITLE: Record<string, string> = {
  "/catalog": "Scene 1 · Catalogue",
  "/request": "Scene 2 · Request",
  "/twin": "Scene 3 · Digital twin",
  "/results": "Scene 4 · Results",
};

export default function App() {
  const { pathname } = useLocation();
  const theme = useDemoStore((s) => s.theme);
  const principal = useDemoStore((s) => s.principal);
  const signIn = useDemoStore((s) => s.signIn);
  const director = useDirector();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Any scene opened first signs in; the catalogue waits for the same sign-in.
  // A failure shows in the scene that needed the call.
  const signedIn = principal !== null;
  useEffect(() => {
    if (!signedIn) signIn().catch(() => undefined);
  }, [signedIn, signIn]);

  return (
    <div className="stage">
      <header className="topbar">
        <span className="topbar__brand">VITEIA</span>
        <span className="topbar__scene">
          {SCENE_TITLE[pathname] ?? ""}
          {director.hint &&
            (director.next
              ? ` — next (space): ${director.next} [${director.position}]`
              : " — no step left (R restarts the demo)")}
        </span>
        {principal && (
          <span className="topbar__who">
            {principal.displayName ?? principal.subject} · {principal.organisation.name}
          </span>
        )}
      </header>
      <main className="scene">
        <Routes>
          <Route path="/" element={<Navigate to="/catalog" replace />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/request" element={<Request />} />
          <Route path="/twin" element={<Twin />} />
          <Route path="/results" element={<Results />} />
        </Routes>
      </main>
    </div>
  );
}
