import { useNavigate } from "react-router-dom";
import { Globe } from "../components/Globe";
import { EuFlag, Icon, type IconName } from "../components/icons";
import { PROJECT_NAME } from "../components/Shell";
import { PHOTOS, greeting } from "../data/look";
import { useDemoStore } from "../store/demoStore";
import "./Projects.css";

/* Projects — start here, come back here (Figma, page Ideas, direction C,
   screen 00). The new-project form and the other projects are drawn, without
   a function: the demo opens the tunnel inspection project and goes on to
   Discover. Left out on purpose: the readiness (TRL) question and the mentor
   call. */

const TESTING: { label: string; icon: IconName }[] = [
  { label: "A robot or machine", icon: "robot" },
  { label: "An XR or VR app", icon: "headset" },
  { label: "An AI model", icon: "chip" },
  { label: "An IoT device", icon: "wifi" },
  { label: "A 5G service", icon: "antenna" },
  { label: "Not sure yet", icon: "compass" },
];

type Project = { name: string; photo: string; step: number; chapter: string; note: string; tone: "action" | "warn" | "ok"; link: string };

const PROJECTS: Project[] = [
  { name: PROJECT_NAME, photo: PHOTOS.sofiaRobot, step: 0, chapter: "01 · Discover", note: "Draft — choose a lab to continue", tone: "action", link: "Continue" },
  { name: "Warehouse AR picking", photo: PHOTOS.vrWoman, step: 1, chapter: "02 · Assess", note: "With the Technical Board · 2–3 days", tone: "warn", link: "View request" },
  { name: "Factory cobot safety", photo: PHOTOS.robotArmLab, step: 4, chapter: "05 · Results", note: "Report ready", tone: "ok", link: "Open results" },
];

export function Projects() {
  const navigate = useNavigate();
  const principal = useDemoStore((s) => s.principal);
  const name = principal?.displayName ?? principal?.subject ?? "";

  return (
    <div className="projects">
      <div className="projects__map">
        <Globe variant="quiet" width={900} height={960} center={[16, 50]} scale={1150} />
      </div>

      <header className="projects__head">
        <div>
          <p className="chapter">{greeting()}, {name}</p>
          <h1 className="title-xl">What do you want to test next?</h1>
        </div>
        <div className="projects__actions">
          <span className="icon-btn"><Icon name="search" /></span>
          <span className="icon-btn"><Icon name="bell" /></span>
        </div>
      </header>

      <section className="new-project glass" aria-label="Start a new project">
        <h2 className="new-project__title">
          <span className="new-project__plus"><Icon name="plus" /></span>
          Start a new project
        </h2>

        <label className="field">
          <span className="field__q"><b>01</b> Give it a name</span>
          <span className="field__input">
            <Icon name="search" />
            <input type="text" placeholder="e.g. Vineyard drone mapping" />
          </span>
        </label>

        <fieldset className="field">
          <legend className="field__q"><b>02</b> What are you testing?</legend>
          <div className="choices">
            {TESTING.map((c, i) => (
              <span key={c.label} className={`choice${i === 0 ? " choice--on" : ""}`}>
                <Icon name={c.icon} />
                {c.label}
              </span>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <textarea rows={2} placeholder="Describe it in a sentence (optional) — e.g. “A four-legged robot that inspects tunnels on construction sites.”" />
          <small className="field__note">
            <Icon name="sparkle" size={14} /> Viteia uses this to suggest labs and draft a test plan for you.
          </small>
        </label>

        <div className="new-project__foot">
          <span className="btn btn--ghost"><Icon name="upload" /> Import from a proposal</span>
          <span className="btn btn--primary"><Icon name="arrowRight" /> Create project</span>
        </div>
      </section>

      <section className="my-projects" aria-label="Your projects">
        <div className="my-projects__head">
          <h2>
            Your projects <span className="my-projects__count">{PROJECTS.length}</span>
          </h2>
          <span className="my-projects__all">See all <Icon name="arrowRight" size={14} /></span>
        </div>
        {PROJECTS.map((p, i) => (
          <article key={p.name} className={`project card${i === 0 ? " project--on" : ""}`}>
            <img className="project__photo" src={p.photo} alt="" />
            <div className="project__body">
              <h3>{p.name}</h3>
              <span className="project__bar" aria-hidden="true">
                {Array.from({ length: 5 }, (_, s) => (
                  <i key={s} className={s < p.step ? "is-done" : s === p.step ? "is-current" : ""} />
                ))}
              </span>
              <p className="project__state">
                <b>{p.chapter}</b>
                <span className={`status status--${p.tone}`}>{p.note}</span>
              </p>
              {i === 0 ? (
                <button type="button" className="project__link" onClick={() => navigate("/catalog")}>
                  {p.link} <Icon name="arrowRight" size={14} />
                </button>
              ) : (
                <span className="project__link">
                  {p.link} <Icon name="arrowRight" size={14} />
                </span>
              )}
            </div>
          </article>
        ))}
      </section>

      <p className="eu-bar glass">
        <EuFlag />
        <span>
          Funded by the European Union
          <small>Digital Europe Programme · 22 partners in 11 countries</small>
        </span>
      </p>
    </div>
  );
}
