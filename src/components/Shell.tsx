import type { ReactNode } from "react";
import type { Principal } from "../api/client";
import { initials } from "../data/look";
import { useDemoStore } from "../store/demoStore";
import { BrandMark } from "./BrandMark";
import { Icon, type IconName } from "./icons";
import "./Shell.css";

/* The persistent sidebar of the design (Figma, direction C, "Journey
   sidebar"). It shows where the user is in the journey; it does not navigate:
   the demo moves on with the space bar, as before. The project switcher, the
   collapse button and the language selector are drawn, without a function.
   Left out on purpose: the mentor, the voucher, chapters 06 "Go to market"
   and 07 "Stay connected". Chapter 05 is "Results". */

type Step = { n: string; label: string; path: string | null };

const JOURNEY: Step[] = [
  { n: "01", label: "Discover", path: "/catalog" },
  { n: "02", label: "Assess", path: null },
  { n: "03", label: "Book", path: "/request" },
  { n: "04", label: "Test", path: "/twin" },
  { n: "05", label: "Results", path: "/results" },
];

const HOME: { label: string; icon: IconName; badge?: number }[] = [
  { label: "Projects", icon: "folder" },
  { label: "Explore labs", icon: "compass" },
  { label: "Messages", icon: "chat", badge: 2 },
  { label: "Documents", icon: "file" },
  { label: "Guides & help", icon: "book" },
];

export const PROJECT_NAME = "Tunnel inspection robot";

function stateOf(i: number, current: number) {
  return i < current ? "done" : i === current ? "current" : "next";
}

function UserCard({ principal, compact }: { principal: Principal | null; compact?: boolean }) {
  if (!principal) return null;
  const name = principal.displayName ?? principal.subject;
  return (
    <div className={`user${compact ? " user--compact" : ""}`} title={`${name} · ${principal.organisation.name}`}>
      <span className="user__avatar">{initials(name)}</span>
      {!compact && (
        <span className="user__text">
          <strong>{name}</strong>
          <small>{principal.organisation.name}</small>
        </span>
      )}
    </div>
  );
}

function Language({ compact }: { compact?: boolean }) {
  return compact ? (
    <span className="lang lang--compact">EN</span>
  ) : (
    <span className="lang">
      <Icon name="translate" />
      English
      <small>EN</small>
      <Icon name="caretDown" size={14} />
    </span>
  );
}

export function Sidebar({ pathname }: { pathname: string }) {
  const principal = useDemoStore((s) => s.principal);
  const current = JOURNEY.findIndex((s) => s.path === pathname);
  const home = pathname === "/projects";
  const rail = pathname === "/twin";

  if (rail) {
    return (
      <aside className="sidebar sidebar--rail" aria-label="Your journey">
        <BrandMark size={30} />
        <span className="sidebar__icon"><Icon name="sidebar" /></span>
        <span className="sidebar__icon sidebar__icon--on"><Icon name="folder" /></span>
        <ol className="rail-steps">
          {JOURNEY.map((s, i) => (
            <li key={s.n} className={`step-dot step-dot--${stateOf(i, current)}`} title={s.label}>
              {i < current ? <Icon name="check" size={14} /> : s.n}
            </li>
          ))}
        </ol>
        <span className="sidebar__spacer" />
        <Language compact />
        <UserCard principal={principal} compact />
      </aside>
    );
  }

  return (
    <aside className="sidebar" aria-label={home ? "Navigation" : "Your journey"}>
      <div className="sidebar__head">
        <span className="sidebar__brand">
          <BrandMark size={32} />
          Viteia
        </span>
        <span className="sidebar__icon"><Icon name="sidebar" /></span>
      </div>

      {home ? (
        <nav className="home-nav">
          {HOME.map((item, i) => (
            <span key={item.label} className={`home-nav__item${i === 0 ? " home-nav__item--on" : ""}`}>
              <Icon name={item.icon} />
              {item.label}
              {item.badge && <span className="home-nav__badge">{item.badge}</span>}
            </span>
          ))}
        </nav>
      ) : (
        <>
          <span className="switcher">
            {PROJECT_NAME}
            <Icon name="caretDown" size={16} />
          </span>
          <p className="sidebar__label">Your journey</p>
          <ol className="journey">
            {JOURNEY.map((s, i) => {
              const state = stateOf(i, current);
              return (
                <li key={s.n} className={`journey__step journey__step--${state}`} aria-current={state === "current" ? "step" : undefined}>
                  <span className="journey__n">{state === "done" ? <Icon name="check" size={14} /> : s.n}</span>
                  {s.label}
                </li>
              );
            })}
          </ol>
        </>
      )}

      <span className="sidebar__spacer" />
      <Language />
      <UserCard principal={principal} />
    </aside>
  );
}

/* The chapter label above each scene title: "CHAPTER 01 · DISCOVER" */
export function Chapter({ path, children }: { path: string; children?: ReactNode }) {
  const i = JOURNEY.findIndex((s) => s.path === path);
  const step = JOURNEY[i];
  return (
    <p className="chapter">
      {step ? `Chapter ${step.n} · ${step.label}` : null}
      {children && <span className="chapter__extra">{children}</span>}
    </p>
  );
}
