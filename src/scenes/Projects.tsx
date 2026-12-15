import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { Domain } from "../api/client";
import { forgetMapCamera, preloadEuMap } from "../components/euMapLoad";
import { EuFlag, Icon, type IconName } from "../components/icons";
import { PROJECT_NAME } from "../components/Shell";
import { PHOTOS, greeting } from "../data/look";
import { useDemoStore } from "../store/demoStore";
import "./Projects.css";

/* Projects — start here, come back here (Figma, page Ideas, direction C,
   screen 00). "Create project" sets the catalogue filters from what is being
   tested (front end only: the API has no projects); the recording opens the
   tunnel inspection project and goes on to Discover. Left out on purpose:
   the readiness (TRL) question and the mentor call. */

/* What the user tests decides which labs Discover opens on: each answer is
   a set of catalogue filters ("Not sure yet" shows every lab). */
const TESTING: { label: string; icon: IconName; domains: Domain[]; photo: string }[] = [
  { label: "A robot or machine", icon: "robot", domains: ["robotics", "digital_twin"], photo: PHOTOS.robotDog },
  { label: "An XR or VR app", icon: "headset", domains: ["xr"], photo: PHOTOS.vrOrange },
  { label: "An AI model", icon: "chip", domains: ["hpc", "simulation"], photo: PHOTOS.robotArmLab },
  { label: "An IoT device", icon: "wifi", domains: ["iot"], photo: PHOTOS.antenna },
  { label: "A 5G service", icon: "antenna", domains: ["5g"], photo: PHOTOS.antenna },
  { label: "Not sure yet", icon: "compass", domains: [], photo: PHOTOS.tunnel },
];

type ProjectCard = { name: string; photo: string; link: string; open?: () => void };

export function Projects() {
  const navigate = useNavigate();
  const principal = useDemoStore((s) => s.principal);
  const project = useDemoStore((s) => s.project);
  // A project made on this screen; the scripted one, renamed or not, keeps its own card
  const created = project && !project.scripted ? project : null;
  const scriptedName = project?.scripted ? project.name : PROJECT_NAME;
  const openScriptedProject = useDemoStore((s) => s.openScriptedProject);
  const createProject = useDemoStore((s) => s.createProject);
  const name = principal?.displayName ?? principal?.subject ?? "";
  const [testing, setTesting] = useState(TESTING[0].label);
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");

  // Discover's 3D map loads while the user fills in the form
  useEffect(() => preloadEuMap(), []);

  // Entering a project: Discover's map opens with its flight in (once;
  // coming back from another step reopens it where it was)
  const enter = () => {
    forgetMapCamera();
    navigate("/catalog");
  };
  // "Continue" on the scripted project: Discover opens under its name,
  // with its own filters, not a created project's
  const enterScripted = () => {
    openScriptedProject();
    enter();
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    const choice = TESTING.find((c) => c.label === testing) ?? TESTING[0];
    createProject(
      { name: projectName.trim() || "Untitled project", testing: choice.label, description: description.trim() },
      choice.domains,
    );
    enter();
  };

  const createdPhoto = TESTING.find((c) => c.label === created?.testing)?.photo ?? PHOTOS.tunnel;
  const projects: ProjectCard[] = [
    ...(created ? [{ name: created.name, photo: createdPhoto, link: "Continue", open: enter }] : []),
    { name: scriptedName, photo: PHOTOS.sofiaRobot, link: "Continue", open: enterScripted },
    { name: "Warehouse AR picking", photo: PHOTOS.vrWoman, link: "View request" },
    { name: "Factory cobot safety", photo: PHOTOS.robotArmLab, link: "Open results" },
  ].slice(0, 3);

  return (
    <div className="projects">

      <header className="projects__head">
        <div>
          <p className="chapter">{greeting()}, {name}</p>
          <h1 className="title-xl">What do you want to test next?</h1>
        </div>
        <div className="projects__actions">
          <span className="icon-btn"><Icon name="bell" /></span>
        </div>
      </header>

      <form className="new-project glass" aria-label="Start a new project" onSubmit={create}>
        <h2 className="new-project__title">Start a new project</h2>

        <label className="field">
          <span className="field__q">Give it a name</span>
          <input
            className="field__input"
            type="text"
            placeholder="e.g. Vineyard drone mapping"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
        </label>

        <fieldset className="field">
          <legend className="field__q">What are you testing?</legend>
          <div className="choices">
            {TESTING.map((c) => (
              <button
                key={c.label}
                type="button"
                className={`choice${testing === c.label ? " choice--on" : ""}`}
                aria-pressed={testing === c.label}
                onClick={(e) => {
                  // Ripple starts where the pointer hit (centre for keyboard)
                  const r = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX ? e.clientX - r.left : r.width / 2;
                  const y = e.clientY ? e.clientY - r.top : r.height / 2;
                  e.currentTarget.style.setProperty("--x", `${x}px`);
                  e.currentTarget.style.setProperty("--y", `${y}px`);
                  setTesting(c.label);
                }}
              >
                <span className="choice__icon"><Icon name={c.icon} /></span>
                <span className="choice__label">{c.label}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <textarea
            rows={2}
            placeholder="Describe it in a sentence (optional) — e.g. “A four-legged robot that inspects tunnels on construction sites.”"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="new-project__foot">
          <button type="submit" className="btn btn--primary">Create project</button>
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

      <p className="eu-bar">
        <EuFlag />
        <span>Funded by the European Union</span>
      </p>
    </div>
  );
}
