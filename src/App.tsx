import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { useDirector } from "./director/useDirector";
import { Catalog } from "./scenes/Catalog";
import { Projects } from "./scenes/Projects";
import { Request } from "./scenes/Request";
import { Twin } from "./scenes/Twin";
import { Results } from "./scenes/Results";
import { SignIn } from "./scenes/SignIn";
import { Sidebar } from "./components/Shell";
import { ApiWidget } from "./components/ApiPanel";
import { useDemoStore } from "./store/demoStore";

/* Layout of the design (Figma, page Ideas, direction C): the sign-in screen
   on its own, every other scene beside the journey sidebar. */
export default function App() {
  const { pathname } = useLocation();
  const theme = useDemoStore((s) => s.theme);
  const contrast = useDemoStore((s) => s.contrast);
  const director = useDirector();
  const signIn = pathname === "/signin" || pathname === "/";

  // The look changes in one step: transitions are held for two frames, so
  // the elements that fade their colours do not lag behind the others
  // (index.css, .look-changing).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("look-changing");
    root.dataset.theme = theme;
    if (contrast === "standard") delete root.dataset.contrast;
    else root.dataset.contrast = contrast;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => root.classList.remove("look-changing"));
    });
    return () => {
      cancelAnimationFrame(frame);
      root.classList.remove("look-changing");
    };
  }, [theme, contrast]);

  const routes = (
    <Routes>
      <Route path="/" element={<Navigate to="/signin" replace />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/projects" element={<SignedIn><Projects /></SignedIn>} />
      <Route path="/catalog" element={<SignedIn><Catalog /></SignedIn>} />
      <Route path="/request" element={<SignedIn><Request /></SignedIn>} />
      <Route path="/twin" element={<SignedIn><Twin /></SignedIn>} />
      <Route path="/results" element={<SignedIn><Results /></SignedIn>} />
    </Routes>
  );

  return (
    <>
      {signIn ? (
        <main className="stage stage--auth">{routes}</main>
      ) : (
        <div className="stage">
          <Sidebar pathname={pathname} />
          <main className="scene">{routes}</main>
          {/* "Behind the portal": outside the product, over every scene */}
          <ApiWidget pathname={pathname} />
        </div>
      )}
      {/* For the presenter only: D shows the next step of the recording */}
      {director.hint && (
        <p className="director-hint" role="status">
          {director.next
            ? `Next (space): ${director.next} [${director.position}]`
            : "No step left (R restarts the demo)"}
        </p>
      )}
    </>
  );
}

/* Every scene after the sign-in screen needs someone signed in; without, the
   sign-in screen is shown first, also after a reset (R). */
function SignedIn({ children }: { children: ReactNode }) {
  const principal = useDemoStore((s) => s.principal);
  return principal ? children : <Navigate to="/signin" replace />;
}
