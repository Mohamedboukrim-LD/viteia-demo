import { Suspense, use, useEffect, useRef, useState, type ComponentProps } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api/client";
import { tracked } from "../api/log";
import { twinSceneModule } from "../components/lazy";
import { Icon, type IconName } from "../components/icons";
import { TelemetryPanel } from "../components/TelemetryPanel";
import { VrModal } from "../components/VrModal";
import type { TwinScene as TwinSceneView } from "../components/TwinScene";
import { clock } from "../data/look";
import { OBSTACLE_EVENT, OBSTACLE_POSITION, PROPOSAL, TWIN_TESTBED_ID, obstacleInjectedMessage } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { useSettledExperiment } from "../store/useSettledExperiment";
import { useReplay } from "../telemetry/useReplay";
// Robot camera feed: Pexels video 16035050 ("Construction workers are
// working on a tunnel"), Pexels License (free, no attribution required);
// re-encoded to 960 px, 8 s, no sound.
import robotCamVideo from "../assets/video/robot-camera.mp4";
import robotCamPoster from "../assets/video/robot-camera.jpg";
import { useMovable } from "./useMovable";
import "./Twin.css";

type TwinSceneProps = ComponentProps<typeof TwinSceneView>;

/* Checkpoints on the scenario timeline: what each kind looks like and says */
const CHECKPOINT = {
  alarm: { icon: "warning", label: "Safety alarm" },
  obstacle: { icon: "cone", label: "Obstacle added" },
  info: { icon: "robot", label: "Robot update" },
} as const;

// Three.js is most of the bundle: it is split out and preloaded by scene 2.
function TwinScene(props: TwinSceneProps) {
  const View = twinSceneModule.loaded()?.TwinScene;
  return View ? <View {...props} /> : <TwinSceneLoading {...props} />;
}

// Only if this scene opens before the preload has finished. A component of
// its own, so the one that suspends on use() also calls it when it resumes.
function TwinSceneLoading(props: TwinSceneProps) {
  const { TwinScene: View } = use(twinSceneModule.preload());
  return <View {...props} />;
}

/* Width the details column covers on the right (panel plus margin), so the
   3D picture can centre on what is left */
const SIDE_COVER = 388;

export function Twin() {
  const experiment = useDemoStore((s) => s.experiment);
  const settleExperiment = useDemoStore((s) => s.settleExperiment);
  const phase = useDemoStore((s) => s.twinPhase);
  const setPhase = useDemoStore((s) => s.setTwinPhase);
  const telemetry = useDemoStore((s) => s.telemetry);
  const setTelemetry = useDemoStore((s) => s.setTelemetry);
  const testbeds = useDemoStore((s) => s.testbeds);
  const [error, setError] = useState<string | null>(null);
  const [injected, setInjected] = useState<{ t: number; message: string }[]>([]);
  // Pause holds the simulation clock (the run itself keeps its booking)
  const [paused, setPaused] = useState(false);
  // The live details column (what's happening, how it's going) stays
  // folded at first, so the simulation has the whole view; "Live data" in
  // the dock opens it
  const [details, setDetails] = useState(false);
  // "View it in VR": how to follow the run from a headset
  const [vr, setVr] = useState(false);
  // The run bar opens onto its details on demand
  const [headOpen, setHeadOpen] = useState(false);
  // The end-of-test card: closed by the user until the next run
  const [dismissed, setDismissed] = useState(false);
  // "See results" from a finished run: stop safely first, then go
  const [toResults, setToResults] = useState(false);
  const navigate = useNavigate();
  // The robot camera tile, bottom left: closed when the scene opens, as its
  // photo does not match the twin; the toggle still shows it
  const [camera, setCamera] = useState(false);
  // Browser full screen, for the simulation only
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => undefined);
  };
  // The live data and the robot camera can be moved around the scene by
  // their headers. Docked on the right, the live data leave the 3D picture
  // to centre on what is left.
  const side = useMovable<HTMLDivElement>(root);
  const sidePos = side.pos;
  const cam = useMovable<HTMLElement>(root);
  // The robot camera feed plays with the simulation
  const feed = useRef<HTMLVideoElement>(null);
  const requestedFor = useRef<string | null>(null);
  // "Run again" after a stop: a new run restarts the scenario from zero
  const [run, setRun] = useState(0);
  const [restarting, setRestarting] = useState(false);

  const nameOf = (id: string) => testbeds.find((t) => t.id === id)?.name ?? id;
  const running = experiment?.status === "running";
  const replay = useReplay(telemetry?.samples ?? null, running && !paused, 100, run);

  // `running` or `stopped` arrives as a status change, read by the store; a
  // start still settling when this scene opens is followed here too.
  useSettledExperiment(setError);

  // On entering the scene: GET /experiments/{id}/telemetry, then replay it.
  useEffect(() => {
    // The ref makes this run once even under StrictMode's double effect, so
    // the result must not be discarded on cleanup.
    if (!experiment || telemetry || requestedFor.current === experiment.id) return;
    requestedFor.current = experiment.id;
    tracked({ method: "GET", path: `/experiments/${experiment.id}/telemetry` }, 200, () =>
      api.getTelemetry(experiment.id),
    )
      .then((batch) => setTelemetry(batch))
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [experiment, telemetry, setTelemetry]);

  // Phase "event": POST /experiments/{id}/events with the scripted stimulus.
  useEffect(() => {
    if (phase !== "event" || !experiment) return;
    let cancelled = false;
    tracked({ method: "POST", path: `/experiments/${experiment.id}/events`, request: OBSTACLE_EVENT }, 202, () =>
      api.injectEvent(experiment.id, OBSTACLE_EVENT),
    )
      .then((ack) => {
        if (cancelled) return;
        setInjected((list) => [
          ...list,
          { t: replay.t, message: obstacleInjectedMessage(ack.eventId) },
        ]);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setPhase("running");
      });
    return () => {
      cancelled = true;
    };
    // replay.t is read once, at injection time, on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, experiment, setPhase]);

  // Phase "stopping": POST /experiments/{id}/stop. The replay freezes.
  // Keyed on the id: storing the `stopping` experiment must not run it again.
  const experimentId = experiment?.id;
  useEffect(() => {
    if (phase !== "stopping" || !experimentId) return;
    let cancelled = false;
    tracked({ method: "POST", path: `/experiments/${experimentId}/stop` }, 202, () =>
      api.stopExperiment(experimentId),
    )
      .then((stopping) => {
        if (cancelled) return;
        // 202 gives `stopping`, shown at once. The store reads on to `stopped`
        // even if the next scene opens first; useSettledExperiment reports a
        // failed stop. The stop was accepted: do not offer to stop again.
        settleExperiment(stopping).catch(() => undefined);
        setPhase("stopped");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(errorMessage(e));
        setPhase("running");
      });
    return () => {
      cancelled = true;
    };
  }, [phase, experimentId, settleExperiment, setPhase]);

  // "See results" asked for a stop: go once the stop is confirmed
  const stoppedNow = experiment?.status === "stopped" || phase === "stopped";
  useEffect(() => {
    if (toResults && stoppedNow) navigate("/results");
  }, [toResults, stoppedNow, navigate]);

  // POST /experiments/{id}/start on the stopped experiment, then follow it
  // to `running` (as the request scene does for the first start)
  const runAgain = () => {
    if (!experiment || restarting) return;
    setRestarting(true);
    setError(null);
    tracked({ method: "POST", path: `/experiments/${experiment.id}/start` }, 202, () => api.startExperiment(experiment.id))
      .then((starting) => settleExperiment(starting))
      .then((settled) => {
        if (settled.experiment.status !== "running") {
          setError("The experiment did not start again. Try once more.");
          return;
        }
        setInjected([]);
        setPaused(false);
        setDismissed(false);
        setRun((r) => r + 1);
        setPhase("running");
      })
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setRestarting(false));
  };

  // Back to the start of the scenario, in the simulation only: the run
  // itself goes on (after a stop, "Run test again" starts it again)
  const restart = () => {
    setDismissed(false);
    setInjected([]);
    setPaused(false);
    setRun((r) => r + 1);
    setPhase("running");
  };

  // Live while the scenario plays: not paused, not at its end, not stopped
  const lastT = telemetry?.samples.at(-1)?.t ?? 30;
  const feedPlaying = camera && experiment?.status === "running" && !paused && replay.t < lastT;
  useEffect(() => {
    const v = feed.current;
    if (!v) return;
    if (feedPlaying) void v.play().catch(() => undefined);
    else v.pause();
  }, [feedPlaying]);

  if (!experiment) {
    return (
      <div className="placeholder">
        <p>No experiment is running.</p>
        <p>Start one from the request scene, or press R to restart the demo.</p>
      </div>
    );
  }

  const sofia = replay.latest[TWIN_TESTBED_ID]?.metrics;
  const names = experiment.testbedIds.map(nameOf);
  const hours = (Date.parse(PROPOSAL.window.end) - Date.parse(PROPOSAL.window.start)) / 3_600_000;
  const controlsOn = running && phase === "running" && !restarting;
  // Stopped (by "Stop safely" or the director): the bar offers to run again
  const stopped = experiment.status === "stopped" || (phase === "stopped" && experiment.status !== "stopping" && !running);
  // The simulation timeline: the length of the scenario and its events
  const samples = telemetry?.samples ?? [];
  const total = samples.length ? samples[samples.length - 1].t : 30;
  const progress = Math.min(1, replay.t / total);
  // The scenario has played to its end: play becomes "replay"
  const finished = running && replay.t >= total;
  const alarms = replay.events.filter((e) => e.severity === "alarm").length;
  // The end card: after the scenario's end or a stop, until closed
  const ending = (finished || stopped) && !dismissed;
  // Results need a stopped experiment: from a finished run, stop safely first
  const seeResults = () => {
    if (stopped) {
      navigate("/results");
      return;
    }
    setToResults(true);
    setPhase("stopping");
  };
  const xrLab = nameOf(experiment.testbedIds.find((id) => id !== TWIN_TESTBED_ID) ?? TWIN_TESTBED_ID);
  const marks = [
    ...samples.flatMap((x) =>
      (x.events ?? []).map((e) => ({
        t: x.t,
        kind: (e.severity === "alarm" ? "alarm" : "info") as keyof typeof CHECKPOINT,
        label: e.type.replace(/-/g, " "),
      })),
    ),
    ...injected.map((e) => ({ t: e.t, kind: "obstacle" as const, label: "obstacle added" })),
  ];

  return (
    <div className={`twin${details && !sidePos ? " twin--details" : ""}${camera ? " twin--camera" : ""}`} ref={root}>
      <div className="twin__view">
        <Suspense fallback={<div className="twin__loading">Loading the digital twin…</div>}>
          <TwinScene
            robotTarget={sofia?.robotPosition ?? null}
            robotSpeed={running && !paused ? (sofia?.robotSpeedMs ?? 0) : 0}
            alarm={replay.alarm !== null}
            obstacle={injected.length > 0}
            obstacleAt={OBSTACLE_POSITION}
            coveredRight={details && !sidePos ? SIDE_COVER : 0}
          />
        </Suspense>
      </div>

      {/* The run bar, top left: one slim line (status, name, time, progress)
          that opens on demand onto the labs, the timeline and the view */}
      <header className={`run${headOpen ? " run--open" : ""}`}>
        <div className="run__bar">
          <button
            type="button"
            className="run__toggle"
            aria-expanded={headOpen}
            aria-controls="run-details"
            onClick={() => setHeadOpen((o) => !o)}
          >
            <span
              className={`run__ring${finished ? " run__ring--done" : ""}`}
              role="progressbar"
              aria-label="Scenario progress"
              aria-valuenow={Math.round(progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              {finished ? (
                <Icon name="check" size={14} />
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle className="run__ring-track" cx="12" cy="12" r="9" />
                  <circle className="run__ring-fill" cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${progress * 100} 100`} />
                </svg>
              )}
            </span>
            <span className="run__text">
              <span className="run__name">{experiment.name}</span>
              <span className={`run__time${finished ? " run__time--done" : paused && running ? " run__time--paused" : ""}`}>
                {finished ? (
                  <>Completed · {clock(total)}</>
                ) : stopped ? (
                  <>
                    Stopped safely · {clock(Math.min(replay.t, total))} <span>of {clock(total)}</span>
                  </>
                ) : (
                  <>
                    {paused && running && "Paused · "}
                    {clock(Math.min(replay.t, total))} <span>of {clock(total)}</span>
                  </>
                )}
              </span>
            </span>
            <Icon name="caretDown" size={16} className="run__caret" />
          </button>
        </div>

        {headOpen && (
          <div id="run-details" className="run__details">
            <div className="run__head">
              <h2 className="run__title">{experiment.name}</h2>
              <p className="run__labs">{names.join(" + ")}</p>
            </div>
            <dl className="run__facts">
              <div>
                <dt>Experiment</dt>
                <dd className="run__mono">{experiment.id}</dd>
              </div>
              <div>
                <dt>Booking used</dt>
                <dd>
                  <span className="run__mono">{clock(replay.t)}</span> of {hours} h
                </dd>
              </div>
            </dl>
            <div className="run__scenario">
              <div className="run__label">
                <span>Scenario</span>
                <span className="run__mono">
                  {clock(Math.min(replay.t, total))} <span className="run__faint">/ {clock(total)}</span>
                </span>
              </div>
            <div className="timeline" aria-label={`Scenario time ${clock(replay.t)} of ${clock(total)}`}>
              <div className="timeline__track">
                <span className="timeline__fill" style={{ width: `${progress * 100}%` }} />
                <span className="timeline__head" style={{ left: `${progress * 100}%` }} />
                {marks.map((m) => (
                  <span
                    key={`${m.t}-${m.kind}`}
                    tabIndex={0}
                    className={`checkpoint checkpoint--${m.kind}${m.t <= replay.t ? " checkpoint--passed" : ""}${
                      m.t / total > 0.65 ? " checkpoint--end" : m.t / total < 0.35 ? " checkpoint--start" : ""
                    } has-tip`}
                    style={{ left: `${Math.min(100, (m.t / total) * 100)}%` }}
                  >
                    <Icon name={CHECKPOINT[m.kind].icon} size={12} />
                    <span className="tooltip" role="tooltip">
                      <strong>{m.label[0].toUpperCase() + m.label.slice(1)}</strong>
                      <span>
                        {CHECKPOINT[m.kind].label} · {clock(m.t)}
                        {m.t > replay.t ? " (coming up)" : ""}
                      </span>
                    </span>
                  </span>
                ))}
              </div>
            </div>
              {marks.length > 0 && (
                <ul className="run__legend">
                  {(["alarm", "obstacle", "info"] as const)
                    .filter((k) => marks.some((m) => m.kind === k))
                    .map((k) => (
                      <li key={k}>
                        <span className={`checkpoint checkpoint--${k} checkpoint--passed checkpoint--key`} aria-hidden="true">
                          <Icon name={CHECKPOINT[k].icon} size={11} />
                        </span>
                        {CHECKPOINT[k].label}
                      </li>
                    ))}
                </ul>
              )}
            </div>
            <p className="run__source">
              <span className="run__source-icon">
                <Icon name="cube" size={14} />
              </span>
              <span>
                Virtual world by <strong>{nameOf(TWIN_TESTBED_ID)}</strong>
              </span>
            </p>
          </div>
        )}
      </header>

      {/* The view switch, top centre: this page shows the simulation; VR
          explains how to follow the same run from a headset */}
      <div className="views glass" role="group" aria-label="View">
        <button type="button" className="views__seg views__seg--on" aria-pressed="true">
          <Icon name="cube" size={16} /> Simulation
          {running && !paused && !finished && <span className="views__live" aria-label="live" />}
        </button>
        <button type="button" className="views__seg" aria-pressed="false" aria-haspopup="dialog" onClick={() => setVr(true)}>
          <Icon name="vr" size={16} /> View in VR
        </button>
      </div>

      {/* The test is over (played to the end, or stopped safely): say so,
          then offer the results or another run */}
      {ending && (
        <section className="done glass" aria-labelledby="done-title" role="status">
          <span className={`done__icon${stopped ? " done__icon--stopped" : ""}`} aria-hidden="true">
            <Icon name="check" size={22} />
          </span>
          <div className="done__text">
            <h3 id="done-title">{stopped ? "Test stopped safely" : "Test complete"}</h3>
            <p>
              {stopped
                ? `Both labs confirmed the stop at ${clock(Math.min(replay.t, total))}.`
                : `The scenario ran to the end: ${clock(total)}, ${replay.events.length} events, ${alarms} safety ${alarms === 1 ? "alarm" : "alarms"} handled.`}
            </p>
          </div>
          <div className="done__actions">
            <button type="button" className="btn" onClick={stopped ? runAgain : restart} disabled={restarting || toResults}>
              <Icon name="restart" size={17} /> {restarting ? "Starting…" : "Run again"}
            </button>
            <button type="button" className="btn btn--primary" onClick={seeResults} disabled={toResults}>
              {toResults ? "Stopping safely…" : "See results"} <Icon name="arrowRight" size={17} />
            </button>
          </div>
          <button type="button" className="close-btn done__close" aria-label="Close and keep watching" onClick={() => setDismissed(true)}>
            <Icon name="x" size={16} />
          </button>
        </section>
      )}

      <div
        ref={side.ref}
        className={`twin__side${details ? "" : " twin__side--closed"}${sidePos ? " twin__side--moved" : ""}`}
        style={sidePos ? { left: sidePos.x, top: sidePos.y } : undefined}
        aria-hidden={!details}
        inert={!details}
      >
        <TelemetryPanel
          replay={replay}
          samples={telemetry?.samples ?? null}
          injected={injected}
          testbedNames={names}
          running={running}
          live={finished || stopped ? "ended" : running && !paused ? "live" : "paused"}
          handle={side.handle}
          onClose={() => setDetails(false)}
        />
      </div>

      {/* The robot's front camera: what the robot sees, with a light
          viewfinder overlay; it flags a person in a red zone */}
      <figure
        ref={cam.ref}
        className={`cam${camera ? "" : " cam--closed"}${replay.alarm ? " cam--alarm" : ""}${cam.pos ? " cam--moved" : ""}`}
        style={cam.pos ? { left: cam.pos.x, top: cam.pos.y } : undefined}
        aria-hidden={!camera}
        inert={!camera}
      >
        <header
          className="cam__head"
          tabIndex={0}
          aria-label="Robot camera panel: drag, or use the arrow keys, to move it. Double click to put it back."
          {...cam.handle}
        >
          <Icon name="grip" size={16} className="cam__grip" />
          <h2 className="cam__heading">Robot camera</h2>
          {(feedPlaying || (paused && running)) && (
            <span className={`live-tag live-tag--${feedPlaying ? "live" : "paused"}`}>{feedPlaying ? "Live" : "Paused"}</span>
          )}
          <button type="button" className="close-btn" aria-label="Close robot camera" onClick={() => setCamera(false)}>
            <Icon name="x" size={16} />
          </button>
        </header>
        <div className="cam__screen">
          <video
            ref={feed}
            className="cam__video"
            src={robotCamVideo}
            poster={robotCamPoster}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label="Robot front camera"
          />
          <span className="cam__frame" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="cam__cross" aria-hidden="true" />
          {replay.alarm && (
            <p className="cam__alert">
              <Icon name="warning" size={14} /> Person in red zone · robot stopped
            </p>
          )}
          <figcaption className="cam__bar">
            <span>CAM 01 · Front</span>
            <span className="cam__stats">
              {sofia?.latencyMs !== undefined && <span>{sofia.latencyMs} ms</span>}
              <span>720p</span>
              <span>{clock(Math.min(replay.t, total))}</span>
            </span>
          </figcaption>
        </div>
      </figure>

      {/* The dock: the main actions only (play, add an obstacle, stop
          safely) and live data; the rest under "More" */}
      <div className="dock glass" role="toolbar" aria-label="Simulation controls">
        {stopped ? (
          <div className="dock__group">
            <span className="dock__stopped">
              <Icon name="check" size={16} /> Stopped safely
            </span>
            {/* the end card offers it too: here only once that card is closed */}
            {!ending && (
              <button type="button" className="btn btn--primary" onClick={runAgain} disabled={restarting}>
                <Icon name="restart" size={17} /> {restarting ? "Starting…" : "Run test again"}
              </button>
            )}
          </div>
        ) : (
          <div className="dock__group">
            <button
              type="button"
              className="dock__play has-tip"
              onClick={finished ? restart : () => setPaused((p) => !p)}
              disabled={!controlsOn}
              aria-label={finished ? "Replay from the start" : paused ? "Resume the simulation" : "Pause the simulation"}
            >
              <Icon name={finished ? "restart" : paused ? "play" : "pause"} size={18} />
              <span className="tooltip" aria-hidden="true">
                {finished ? "Replay" : paused ? "Resume" : "Pause"}
              </span>
            </button>
            <button type="button" className="btn" onClick={() => setPhase("event")} disabled={!controlsOn}>
              <Icon name="cone" /> Add an obstacle
            </button>
            {/* the safety action: always in reach, always red */}
            <button type="button" className="btn btn--danger" onClick={() => setPhase("stopping")} disabled={!controlsOn}>
              <Icon name="stop" /> Stop safely
            </button>
          </div>
        )}
        <span className="dock__sep" aria-hidden="true" />
        <div className="dock__group">
          <button
            type="button"
            className={`dock__tool has-tip${details ? " dock__tool--on" : ""}`}
            aria-pressed={details}
            aria-label="Live data"
            onClick={() => setDetails((d) => !d)}
          >
            <Icon name="pulse" size={18} />
            {!details && replay.alarm !== null && <span className="dock__alert" aria-hidden="true" />}
            <span className="tooltip" aria-hidden="true">
              {details ? "Hide live data" : "Show live data"}
            </span>
          </button>
          <More
            items={[
              ...(stopped ? [] : [{ icon: "restart" as IconName, label: "Restart simulation", disabled: !controlsOn, onSelect: restart }]),
              { icon: "camera", label: "Robot camera", checked: camera, onSelect: () => setCamera((c) => !c) },
              { icon: full ? "exitFullscreen" : "fullscreen", label: full ? "Exit full screen" : "Full screen", onSelect: toggleFull },
            ]}
          />
        </div>
      </div>
      <VrModal open={vr} onClose={() => setVr(false)} experimentId={experiment.id} xrLab={xrLab} />
      {error && (
        <p role="alert" className="twin__error">
          {error}
        </p>
      )}
    </div>
  );
}

type MoreItem = { icon: IconName; label: string; checked?: boolean; disabled?: boolean; onSelect: () => void };

/* "More": the secondary tools, in a menu that opens above the dock. Closes
   on a choice, a click outside or Escape (the focus goes back to it). */
function More({ items }: { items: MoreItem[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    root.current?.querySelector<HTMLElement>("[role^=menuitem]:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div className="more" ref={root}>
      <button
        ref={button}
        type="button"
        className={`dock__tool has-tip${open ? " dock__tool--on" : ""}`}
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" size={20} />
        {!open && (
          <span className="tooltip" aria-hidden="true">
            More
          </span>
        )}
      </button>
      {open && (
        <div className="more__menu" role="menu" aria-label="More">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={item.checked}
              className="more__item"
              disabled={item.disabled}
              onClick={() => {
                item.onSelect();
                setOpen(false);
              }}
            >
              <Icon name={item.icon} size={17} />
              <span>{item.label}</span>
              {item.checked !== undefined && (
                <span className={`more__switch${item.checked ? " more__switch--on" : ""}`} aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
