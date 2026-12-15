import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { Domain } from "../api/client";
import { forgetMapCamera, preloadEuMap } from "../components/euMapLoad";
import { Icon, type IconName } from "../components/icons";
import { PROJECT_NAME } from "../components/Shell";
import { DOMAIN_ICON, DOMAIN_LABEL, PHOTOS } from "../data/look";
import { useDemoStore, type When, type WhenRange } from "../store/demoStore";
import { DelaySegment, WhenSegment } from "../components/TestbedFilters";
import "./Projects.css";

/* Projects: start here, come back here (Figma, page Ideas, direction C,
   screen 00). "Create project" sets the catalogue filters (capabilities,
   delay, when) from the form (front end only: the API has no projects); the recording opens the
   tunnel inspection project and goes on to Discover. Left out on purpose:
   the readiness (TRL) question and the mentor call. */

const DOMAINS = Object.keys(DOMAIN_LABEL) as Domain[];

/* The photo of a created project, from its first capability */
const DOMAIN_PHOTO: Partial<Record<Domain, string>> = {
  robotics: PHOTOS.robotDog,
  digital_twin: PHOTOS.robotDog,
  xr: PHOTOS.vrOrange,
  hpc: PHOTOS.robotArmLab,
  simulation: PHOTOS.robotArmLab,
  iot: PHOTOS.antenna,
  "5g": PHOTOS.antenna,
};

type ProjectCard = { name: string; photo: string; link: string; open?: () => void };

export function Projects() {
  const navigate = useNavigate();
  // The project made on this screen and the scripted one each keep their card
  const created = useDemoStore((s) => s.createdProject);
  const scriptedName = useDemoStore((s) => s.scriptedName) ?? PROJECT_NAME;
  const openScriptedProject = useDemoStore((s) => s.openScriptedProject);
  const openCreatedProject = useDemoStore((s) => s.openCreatedProject);
  const createProject = useDemoStore((s) => s.createProject);
  const [projectName, setProjectName] = useState("");
  // What is being tested: the catalogue's capabilities, several at once, or
  // "not sure yet" (every lab). The same choices as Discover's filter.
  const [domains, setDomains] = useState<Domain[]>([]);
  const [unsure, setUnsure] = useState(false);
  const [maxLatency, setMaxLatency] = useState<number | null>(null);
  const [when, setWhen] = useState<When>("anytime");
  const [whenRange, setWhenRange] = useState<WhenRange | null>(null);

  // Discover's 3D map loads while the user fills in the form
  useEffect(() => preloadEuMap(), []);

  // Entering a project: Discover's map opens with its flight in (once;
  // coming back from another step reopens it where it was)
  const enter = () => {
    forgetMapCamera();
    navigate("/catalog");
  };
  // "Continue" opens that project: Discover under its name, with its filters
  const enterScripted = () => {
    openScriptedProject();
    enter();
  };
  const enterCreated = () => {
    openCreatedProject();
    enter();
  };

  const toggleDomain = (d: Domain) => {
    setUnsure(false);
    setDomains((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]));
  };
  const pickUnsure = () => {
    setDomains([]);
    setUnsure((u) => !u);
  };

  // "Create project" waits for the two answers the project needs: a name and
  // what is being tested. Delay and when are optional (any delay, anytime).
  const named = projectName.trim().length > 0;
  const chosen = domains.length > 0 || unsure;
  const ready = named && chosen;

  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    createProject({ name: projectName.trim(), domains }, { maxLatency, when, whenRange: when === "custom" ? whenRange : null });
    enter();
  };

  const createdPhoto = (created?.domains[0] && DOMAIN_PHOTO[created.domains[0]]) || PHOTOS.tunnel;
  const projects: ProjectCard[] = [
    ...(created ? [{ name: created.name, photo: createdPhoto, link: "Continue", open: enterCreated }] : []),
    { name: scriptedName, photo: PHOTOS.sofiaRobot, link: "Continue", open: enterScripted },
    { name: "Warehouse AR picking", photo: PHOTOS.vrWoman, link: "View request" },
    { name: "Factory cobot safety", photo: PHOTOS.robotArmLab, link: "Open results" },
  ].slice(0, 3);

  return (
    <div className="projects">

      <form className="new-project" aria-labelledby="new-project-title" onSubmit={create}>
        <h1 id="new-project-title" className="new-project__title">What do you want to test next?</h1>

        <label className="field">
          <span className="field__q">Project name</span>
          <input
            className="field__input"
            type="text"
            placeholder="e.g. Vineyard drone mapping"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
        </label>

        <fieldset className="field">
          <legend className="field__q">
            What are you testing?
          </legend>
          <div className="tiles">
            {DOMAINS.map((d) => (
              <Tile key={d} icon={DOMAIN_ICON[d]} label={DOMAIN_LABEL[d]} on={domains.includes(d)} onClick={() => toggleDomain(d)} />
            ))}
            <Tile icon="compass" label="Not sure yet" on={unsure} onClick={pickUnsure} />
          </div>
        </fieldset>

        <div className="field">
          <span className="field__q" id="new-project-needs">
            Delay and timing
          </span>
          <div className="searchbar searchbar--inset" role="group" aria-labelledby="new-project-needs">
            <DelaySegment value={maxLatency} onChange={setMaxLatency} />
            <WhenSegment
              when={when}
              range={whenRange}
              onWhen={setWhen}
              onRange={(r) => {
                setWhenRange(r);
                setWhen("custom");
              }}
            />
          </div>
        </div>

        <div className="new-project__foot">
          <button type="submit" className="btn btn--primary new-project__go" disabled={!ready}>
            Create project <Icon name="arrowRight" size={16} />
          </button>
        </div>
      </form>

      <section className="my-projects" aria-label="Your projects">
        <div className="my-projects__head">
          <h2>
            Your projects
          </h2>
          <span className="my-projects__all">See all <Icon name="arrowRight" size={14} /></span>
        </div>
        {projects.map((p, i) => (
          <article key={`${i}-${p.name}`} className={`project card${i === 0 ? " project--on" : ""}`}>
            <span className="project__frame">
              <img className="project__photo" src={p.photo} alt="" />
            </span>
            <h3 className="project__title">{p.name}</h3>
            {/* Stretched over the whole card; the label only shows on hover or focus */}
            <button
              type="button"
              className="project__link"
              onClick={p.open}
              aria-label={`${p.link}: ${p.name}`}
            >
              <span className="project__cta">
                {p.link}
                <Icon name="arrowRight" size={14} />
              </span>
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

/* A capability tile: icon on top, name below; on, it fills with the action
   colour and shows a check. Several can be on at once. */
function Tile({ icon, label, on, onClick }: { icon: IconName; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`tile${on ? " tile--on" : ""}`} aria-pressed={on} onClick={onClick}>
      <span className="tile__icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="tile__label">{label}</span>
      <span className="tile__check" aria-hidden="true">
        <Icon name="check" size={12} />
      </span>
    </button>
  );
}
