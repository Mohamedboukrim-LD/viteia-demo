import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useDemoStore } from "../store/demoStore";
import { BrandMark } from "./BrandMark";
import { Icon, type IconName } from "./icons";
import "./Shell.css";

/* The persistent sidebar (Figma, direction C, "Journey sidebar"). On the
   projects screen it is the app navigation; inside a project it shows the
   journey. Every entry with a screen navigates; the brand and "All
   projects" go back to the projects. The button next to the brand collapses
   it to a rail of icons (the twin opens collapsed); the switch at the
   bottom changes between the light and the dark theme. The demo still moves
   on with the space bar as well.
   Left out on purpose: the mentor, the voucher, the Assess step, and the
   Figma's chapters 06 "Go to market" and 07 "Stay connected". */

type Step = { n: string; label: string; path: string | null };

const JOURNEY: Step[] = [
  { n: "01", label: "Discover", path: "/catalog" },
  { n: "02", label: "Book", path: "/request" },
  { n: "03", label: "Test", path: "/twin" },
  { n: "04", label: "Results", path: "/results" },
];

const KIND_ICON: Record<string, IconName> = {
  "A robot or machine": "robot",
  "An XR or VR app": "headset",
  "An AI model": "chip",
  "An IoT device": "wifi",
  "A 5G service": "antenna",
  "Not sure yet": "compass",
};

/* Explore labs, messages, documents and guides have no screen of their own
   in the demo: the labs open from a project (Create project or Continue) */
const HOME: { label: string; icon: IconName; path: string | null; badge?: number }[] = [
  { label: "Projects", icon: "folder", path: "/projects" },
  { label: "Explore labs", icon: "compass", path: null },
  { label: "Messages", icon: "chat", path: null, badge: 2 },
  { label: "Documents", icon: "file", path: null },
  { label: "Guides & help", icon: "book", path: null },
];

export const PROJECT_NAME = "Tunnel inspection robot";

function stateOf(i: number, current: number) {
  return i < current ? "done" : i === current ? "current" : "next";
}

function ProjectHead({ name, icon }: { name: string; icon: IconName }) {
  const renameProject = useDemoStore((s) => s.renameProject);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (editing) { inputRef.current?.focus(); inputRef.current?.select(); } }, [editing]);

  // The draft starts from the current name each time editing starts
  const startEditing = () => {
    setDraft(name);
    setEditing(true);
  };

  const commit = () => {
    const next = draft.trim();
    if (next && next !== name) renameProject(next);
    setEditing(false);
  };

  return (
    <div className="project-head sidebar__text">
      <span className="project-head__icon"><Icon name={icon} size={18} /></span>
      {editing ? (
        <input
          ref={inputRef}
          className="project-head__input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          aria-label="Project name"
        />
      ) : (
        <strong className="project-head__name" onDoubleClick={startEditing}>{name}</strong>
      )}
      <button
        type="button"
        className="project-head__edit"
        aria-label={editing ? "Save project name" : "Edit project name"}
        title={editing ? "Save" : "Rename project"}
        // Keeps the focus in the input: its blur would commit and close the
        // editor before the click, which would then open it again
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (editing ? commit() : startEditing())}
      >
        <Icon name={editing ? "check" : "pencil"} size={14} />
      </button>
    </div>
  );
}

/* Language: a small chip (drawn only) */
function Language() {
  return (
    <span className="lang" data-tip="Language: English">
      <Icon name="translate" size={16} />
      <span className="sidebar__text">EN</span>
    </span>
  );
}

/* Light / dark: a compact track with a sliding knob. Both icons sit on the
   track; the knob carries the active one. */
function ThemeSwitch() {
  const theme = useDemoStore((s) => s.theme);
  const setTheme = useDemoStore((s) => s.setTheme);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className={`theme-switch theme-switch--${theme}`}
      role="switch"
      aria-checked={theme === "dark"}
      aria-label="Dark mode"
      data-tip={`Switch to ${next} mode`}
      onClick={() => setTheme(next)}
    >
      <span className="theme-switch__knob" aria-hidden="true" />
      <Icon className="theme-switch__icon theme-switch__icon--sun" name="sun" size={15} />
      <Icon className="theme-switch__icon theme-switch__icon--moon" name="moon" size={14} />
    </button>
  );
}

export function Sidebar({ pathname }: { pathname: string }) {
  const navigate = useNavigate();
  const navCollapsed = useDemoStore((s) => s.navCollapsed);
  const setNavCollapsed = useDemoStore((s) => s.setNavCollapsed);
  const projectName = useDemoStore((s) => s.project?.name) ?? PROJECT_NAME;
  const projectKind = useDemoStore((s) => s.project?.testing) ?? "A robot or machine";
  // Who is signed in and for which organisation (GET /auth/me)
  const principal = useDemoStore((s) => s.principal);
  const person = principal?.displayName ?? principal?.subject;
  const initials = (person ?? "")
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const current = JOURNEY.findIndex((s) => s.path === pathname);
  const home = pathname === "/projects";
  const collapsed = navCollapsed ?? pathname === "/twin";

  return (
    <aside
      className={`sidebar${collapsed ? " sidebar--collapsed" : ""}`}
      aria-label={home ? "Navigation" : "Your journey"}
    >
      <div className="sidebar__head">
        {home ? (
          <button type="button" className="sidebar__brand" onClick={() => navigate("/projects")} title="Projects">
            <BrandMark size={28} />
            <span className="sidebar__text">Viteia</span>
          </button>
        ) : (
          <button type="button" className="back-link" onClick={() => navigate("/projects")} data-tip="All projects" aria-label="Back to all projects">
            <Icon name="caretLeft" size={16} />
            <span className="sidebar__text">All projects</span>
          </button>
        )}
        <button
          type="button"
          className="sidebar__toggle"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          data-tip={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setNavCollapsed(!collapsed)}
        >
          <Icon name="sidebar" size={18} />
        </button>
      </div>

      {home ? (
        <nav className="home-nav" aria-label="Workspace">
          <p className="sidebar__label sidebar__text">Workspace</p>
          {HOME.map((item) => {
            const on = item.path === pathname;
            return (
              <button
                key={item.label}
                type="button"
                className={`home-nav__item${on ? " home-nav__item--on" : ""}`}
                aria-current={on ? "page" : undefined}
                aria-disabled={item.path ? undefined : true}
                data-tip={item.path ? item.label : `${item.label} (not in the demo)`}
                onClick={() => item.path && navigate(item.path)}
              >
                <Icon name={item.icon} size={18} />
                <span className="sidebar__text">{item.label}</span>
                {item.badge && <span className="home-nav__badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>
      ) : (
        <>
          <ProjectHead name={projectName} icon={KIND_ICON[projectKind] ?? "folder"} />
          <ol className="journey">
            {JOURNEY.map((s, i) => {
              const state = stateOf(i, current);
              return (
                <li key={s.n}>
                  <button
                    type="button"
                    className={`journey__step journey__step--${state}`}
                    aria-current={state === "current" ? "step" : undefined}
                    aria-disabled={s.path ? undefined : true}
                    data-tip={s.path ? `${s.n} · ${s.label}` : `${s.label} (not in the demo)`}
                    onClick={() => s.path && navigate(s.path)}
                  >
                    <span className="journey__n">{state === "done" ? <Icon name="check" size={14} /> : s.n}</span>
                    <span className="sidebar__text">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <span className="sidebar__spacer" />
      <div className="sidebar__foot">
        {principal && (
          <div className="user" title={`${person} · ${principal.organisation.name}`}>
            <span className="user__avatar" aria-hidden="true">{initials}</span>
            <span className="user__text sidebar__text">
              <strong>{person}</strong>
              <small>{principal.organisation.name}</small>
            </span>
          </div>
        )}
        <div className="sidebar__controls">
          <Language />
          <ThemeSwitch />
        </div>
      </div>
    </aside>
  );
}

/* The small mono line above a scene title (the results' run and date) */
export function Chapter({ children }: { path?: string; children?: ReactNode }) {
  return children ? <p className="chapter">{children}</p> : null;
}
