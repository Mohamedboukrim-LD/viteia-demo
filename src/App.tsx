import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { useDirector } from "./director/useDirector";
import { Catalog } from "./scenes/Catalog";
import { Request } from "./scenes/Request";
import { Twin } from "./scenes/Twin";
import { Results } from "./scenes/Results";
import { SignIn } from "./scenes/SignIn";
import { useDemoStore } from "./store/demoStore";

const SCENE_TITLE: Record<string, string> = {
  "/signin": "Sign-in",
  "/catalog": "Scene 1 · Catalogue",
  "/request": "Scene 2 · Request",
  "/twin": "Scene 3 · Digital twin",
  "/results": "Scene 4 · Results",
};

export default function App() {
  const { pathname } = useLocation();
  const theme = useDemoStore((s) => s.theme);
  const principal = useDemoStore((s) => s.principal);
  const director = useDirector();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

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
          <Route path="/" element={<Navigate to="/signin" replace />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/catalog" element={<SignedIn><Catalog /></SignedIn>} />
          <Route path="/request" element={<SignedIn><Request /></SignedIn>} />
          <Route path="/twin" element={<SignedIn><Twin /></SignedIn>} />
          <Route path="/results" element={<SignedIn><Results /></SignedIn>} />
        </Routes>
      </main>
    </div>
  );
}

/* Every scene after the sign-in screen needs someone signed in; without, the
   sign-in screen is shown first, also after a reset (R). */
function SignedIn({ children }: { children: ReactNode }) {
  const principal = useDemoStore((s) => s.principal);
  return principal ? children : <Navigate to="/signin" replace />;
}
