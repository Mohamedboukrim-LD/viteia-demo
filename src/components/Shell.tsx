import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import portrait from "../assets/photos/eleanor-hughes.jpg";
import { DOMAIN_ICON } from "../data/look";
import { useDemoStore } from "../store/demoStore";
import { Icon, type IconName } from "./icons";
import { Settings } from "./Settings";
import "./Shell.css";

/* The persistent sidebar (Figma, direction C, "Journey sidebar"). On the
   projects screen it is the app navigation; inside a project it shows the
   journey. Every entry with a screen navigates. At the top of the projects
   screen, as in Notion or Linear, the account: who is
   signed in, with its menu (Settings: theme, contrast and language; sign
   out); inside a project its place goes to "All projects", the way back,
   so the journey stays in focus. The logo lives on the sign-in page and in
   the browser tab. The button at the top right collapses the sidebar to a
   rail of icons (the twin opens collapsed). The demo still moves on with the space bar as well.
   Left out on purpose: the mentor, the voucher, the Assess step, and the
   Figma's chapters 06 "Go to market" and 07 "Stay connected". */

/* The journey, one icon per step: find labs on the map (the compass, as
   "Explore labs"), book them (a calendar with a tick), run the test (the
   lab flask), read the results (a rising chart). A finished step keeps its
   icon, with a small green tick on the ring.
   `locked` says why a step is not open yet: the tooltip of a locked step
   (and, short, the collapsed rail's). */
type Step = { label: string; icon: IconName; path: string; locked: string; short: string };

const JOURNEY: Step[] = [
  { label: "Discover", icon: "compass", path: "/catalog", locked: "", short: "" },
  {
    label: "Book",
    icon: "calendarCheck",
    path: "/request",
    locked: "Choose at least one lab in Discover to book it.",
    short: "choose labs first",
  },
  {
    label: "Test",
    icon: "flask",
    path: "/twin",
    locked: "Confirm the booking and start the experiment in Book.",
    short: "start the experiment first",
  },
  {
    label: "Results",
    icon: "chartUp",
    path: "/results",
    locked: "Results open once the test run has stopped.",
    short: "finish the test first",
  },
];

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

type StepState = { state: "current" | "done" | "next" | "locked"; finished: boolean };

/* A step opens once the one before it is finished: Discover when labs are
   picked (or the request was opened), Book when the experiment has
   started, Test when the run has stopped. A step once reached stays open,
   so going back never locks the way forward again. Only the sidebar is
   gated: the director (space bar) still moves the recording on. */
function useJourney(current: number) {
  const reached = useDemoStore((s) => s.journeyReached);
  const reachJourney = useDemoStore((s) => s.reachJourney);
  const picked = useDemoStore((s) => s.requestLabIds.length > 0 || s.requestPhase !== "idle");
  const started = useDemoStore((s) => s.requestPhase === "started");
  const stopped = useDemoStore((s) => s.twinPhase === "stopped");

  useEffect(() => {
    if (current >= 0) reachJourney(current);
  }, [current, reachJourney]);

  const finished = [picked, started, stopped, false].map((f, i) => f || i < reached);
  return JOURNEY.map((_, i): StepState => {
    const state =
      i === current ? "current" : finished[i] ? "done" : i === 0 || i <= reached || finished[i - 1] ? "next" : "locked";
    return { state, finished: finished[i] };
  });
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

/* The account, at the top: photo and name (GET /auth/me).
   The photo is a stock portrait (Unsplash, free licence) standing in for
   the profile picture the identity provider does not send.
   Its menu: who is signed in, Settings (theme, contrast, language), and sign
   out, which ends the take and goes back to the sign-in. */
function Account() {
  const navigate = useNavigate();
  const principal = useDemoStore((s) => s.principal);
  const reset = useDemoStore((s) => s.reset);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const name = principal?.displayName ?? principal?.subject ?? "Eleanor Hughes";
  const organisation = principal?.organisation.name;

  // Closes on a click elsewhere or on Escape
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="account" ref={box}>
      <button
        type="button"
        className="account__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${name}`}
        data-tip={name}
        onClick={() => setOpen((o) => !o)}
      >
        <img className="user__avatar" src={portrait} alt="" />
        <span className="account__text sidebar__text">
          <strong>{name}</strong>
          {organisation && <small>{organisation}</small>}
        </span>
        <Icon name="caretDown" size={14} className="account__caret sidebar__text" />
      </button>

      {open && (
        <div className="account__menu" role="menu" aria-label="Account">
          <div className="account__who">
            <img className="user__avatar" src={portrait} alt="" />
            <span className="account__text">
              <strong>{name}</strong>
              {organisation && <small>{organisation}</small>}
            </span>
          </div>
          <button
            type="button"
            role="menuitem"
            className="account__item"
            onClick={() => {
              setOpen(false);
              setSettings(true);
            }}
          >
            <Icon name="gear" size={16} />
            Settings
          </button>
          <span className="account__sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="account__item"
            onClick={() => {
              setOpen(false);
              reset();
              navigate("/signin");
            }}
          >
            <Icon name="signOut" size={16} />
            Sign out
          </button>
        </div>
      )}

      <Settings open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}

export function Sidebar({ pathname }: { pathname: string }) {
  const navigate = useNavigate();
  const navCollapsed = useDemoStore((s) => s.navCollapsed);
  const setNavCollapsed = useDemoStore((s) => s.setNavCollapsed);
  const projectName = useDemoStore((s) => s.project?.name) ?? PROJECT_NAME;
  // The project's icon: its first capability; the scripted project tests a robot
  const projectDomain = useDemoStore((s) => (s.project ? (s.project.domains[0] ?? null) : "robotics"));
  const current = JOURNEY.findIndex((s) => s.path === pathname);
  const states = useJourney(current);
  const home = pathname === "/projects";
  const collapsed = navCollapsed ?? pathname === "/twin";

  return (
    <aside
      className={`sidebar${collapsed ? " sidebar--collapsed" : ""}`}
      aria-label={home ? "Navigation" : "Your journey"}
    >
      <div className="sidebar__head">
        {home ? (
          <Account />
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
          <ProjectHead name={projectName} icon={projectDomain ? DOMAIN_ICON[projectDomain] : "compass"} />
          <ol className="journey">
            {JOURNEY.map((s, i) => {
              const { state, finished } = states[i];
              const locked = state === "locked";
              return (
                <li key={s.label}>
                  <button
                    type="button"
                    className={`journey__step journey__step--${state}${locked ? " has-tip" : ""}`}
                    aria-current={state === "current" ? "step" : undefined}
                    aria-disabled={locked || undefined}
                    aria-describedby={locked ? `journey-lock-${i}` : undefined}
                    data-tip={locked ? `${s.label}: ${s.short}` : s.label}
                    onClick={() => !locked && navigate(s.path)}
                  >
                    <span className="journey__mark">
                      <Icon name={s.icon} size={16} />
                      {finished && (
                        <span className="journey__tick">
                          <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true">
                            <path d="M2 5.2 4.1 7.2 8 3" />
                          </svg>
                        </span>
                      )}
                    </span>
                    <span className="sidebar__text">
                      {s.label}
                      {finished && <span className="sr-only"> (done)</span>}
                    </span>
                    {locked && (
                      <>
                        <Icon name="lock" size={14} className="journey__lock sidebar__text" />
                        <span id={`journey-lock-${i}`} className="tooltip journey__tip" role="tooltip">
                          <strong>Locked</strong>
                          <span>{s.locked}</span>
                        </span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </aside>
  );
}

/* The small mono line above a scene title (the results' run and date) */
export function Chapter({ children }: { path?: string; children?: ReactNode }) {
  return children ? <p className="chapter">{children}</p> : null;
}
