import { Suspense, use, useEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api/client";
import { tracked } from "../api/log";
import { twinSceneModule } from "../components/lazy";
import { Icon, type IconName } from "../components/icons";
import { TelemetryPanel } from "../components/TelemetryPanel";
import { VrModal } from "../components/VrModal";
import type { TwinScene as TwinSceneView } from "../components/TwinScene";
import { clock } from "../data/look";
import {
  OBSTACLE_EVENT,
  OBSTACLE_POSITION,
  OBSTACLE_RUN_EXAMPLE,
  PROPOSAL,
  TWIN_TESTBED_ID,
  headsetsBooked,
  obstacleInjectedMessage,
} from "../data/proposal";
import { headsetsNow, headsetsText } from "../data/site";
import { useDemoStore } from "../store/demoStore";
import { usePlanStore } from "../store/planStore";
import { duration } from "../plan/model";
import { currentIndex, scenariosOf } from "./scenarios";
import { useSettledExperiment } from "../store/useSettledExperiment";
import { mergeSamples } from "../telemetry/merge";
import { useReplay } from "../telemetry/useReplay";
// Robot camera feed: Pexels video 16035050 ("Construction workers are
// working on a tunnel"), Pexels License (free, no attribution required);
// re-encoded to 960 px, 8 s, no sound.
import robotCamVideo from "../assets/video/robot-camera.mp4";
import robotCamPoster from "../assets/video/robot-camera.jpg";
import { useMovable } from "./useMovable";
import "./Twin.css";

type TwinSceneProps = ComponentProps<typeof TwinSceneView>;

/* What happened during a scenario: what each kind looks like and says */
const CHECKPOINT = {
  alarm: { icon: "warning", label: "Safety alarm" },
  obstacle: { icon: "cone", label: "Obstacle added" },
  info: { icon: "robot", label: "Robot update" },
} as const;

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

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
  // The obstacle of this run, in the store with the telemetry it changed,
  // so coming back to this step finds it again
  const obstacleEventId = useDemoStore((s) => s.obstacleEventId);
  const obstacleAt = useDemoStore((s) => s.obstacleAt);
  const setObstacle = useDemoStore((s) => s.setObstacle);
  const testbeds = useDemoStore((s) => s.testbeds);
  // The booking the run is judged against: the one made from the plan, or
  // the scripted one when the demo started on the test
  const booking = useDemoStore((s) => s.proposal) ?? PROPOSAL;
  const [error, setError] = useState<string | null>(null);
  // Pause holds the simulation clock (the run itself keeps its booking)
  const [paused, setPaused] = useState(false);
  // The live details column (what's happening, how it's going) stays
  // folded, so the simulation has the whole view: the dock has no "Live
  // data" button
  const [details, setDetails] = useState(false);
  // "View it in VR": how to follow the run from a headset
  const [vr, setVr] = useState(false);
  // The run bar, open at first on the scenarios the test plays one after
  // the other; it folds to one line on demand
  const [headOpen, setHeadOpen] = useState(true);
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
  // Where a run starts on the simulation's clock: 0, or a scenario's start
  const [from, setFrom] = useState(0);
  const [restarting, setRestarting] = useState(false);

  const plan = usePlanStore((s) => s.plan);
  // A short note when one scenario hands over to the next
  const [handover, setHandover] = useState<{ done: string; next: string } | null>(null);
  const lastIndex = useRef(0);
  const nameOf = (id: string) => testbeds.find((t) => t.id === id)?.name ?? id;
  const running = experiment?.status === "running";
  const replay = useReplay(telemetry?.samples ?? null, running && !paused, 100, run, from);
  // The obstacle added during the run: when, what the run card says, and
  // where it landed (the position sent in POST /events). Shown once the
  // replay has reached it: back on this step, the replay starts over.
  const injected =
    obstacleEventId !== null && obstacleAt !== null && obstacleAt <= replay.t
      ? [{ t: obstacleAt, message: obstacleInjectedMessage(obstacleEventId), at: OBSTACLE_POSITION }]
      : [];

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

  // Keyed on the id: storing a new status of the experiment must not run the
  // phase effects below again.
  const experimentId = experiment?.id;

  // One obstacle per run, while the scenario runs: the robot meets it at the
  // end of the scenario, so after the end it could not react any more. Not
  // before the run's telemetry is in: the reaction is merged into it.
  const obstacleOpen = !obstacleEventId && telemetry !== null && !replay.finished;

  // Phase "event": POST /experiments/{id}/events with the scripted stimulus,
  // then GET /telemetry?since= for what the robot does about it. The stop
  // comes from the testbed's telemetry, not from the portal.
  useEffect(() => {
    if (phase !== "event" || !experimentId) return;
    if (!obstacleOpen) {
      setPhase("running");
      return;
    }
    let cancelled = false;
    const t = replay.t;
    // Samples up to here are already received; the reading replaces the rest
    // (`since` always, 0 included: this read is the reaction, not the run)
    const since = Math.floor(t);
    const telemetryPath = `/experiments/${experimentId}/telemetry?since=${since}`;
    tracked({ method: "POST", path: `/experiments/${experimentId}/events`, request: OBSTACLE_EVENT }, 202, () =>
      api.injectEvent(experimentId, OBSTACLE_EVENT),
    )
      .then((ack) => {
        if (cancelled) return;
        return tracked({ method: "GET", path: telemetryPath }, 200, () =>
          api.getTelemetry(experimentId, since, OBSTACLE_RUN_EXAMPLE),
        ).then((batch) => {
          const replayed = useDemoStore.getState().telemetry;
          if (cancelled || !replayed) return;
          setTelemetry({ ...replayed, samples: mergeSamples(replayed.samples, batch.samples, since) });
          // The run has the obstacle once the reaction is in: a failed or
          // discarded reading leaves the results, the run card, the twin and
          // the button as before
          setObstacle({ eventId: ack.eventId, at: t });
        });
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
    // replay.t and obstacleOpen are read once, at injection time, on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, experimentId, setPhase]);

  // Phase "stopping": POST /experiments/{id}/stop. The replay freezes.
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

  // A rerun from `at` keeps the obstacle only if it was added before `at`.
  // Without it, the run is the one without the obstacle: read the telemetry
  // again from the start.
  const keepObstaclesBefore = (at: number) => {
    const added = useDemoStore.getState().obstacleAt;
    if (added !== null && added >= at) {
      setObstacle(null);
      requestedFor.current = null;
      setTelemetry(null);
    }
  };

  // POST /experiments/{id}/start on the stopped experiment, then follow it
  // to `running` (as the request scene does for the first start)
  const runAgain = (at = 0) => {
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
        keepObstaclesBefore(at);
        setPaused(false);
        setFrom(at);
        setRun((r) => r + 1);
        setPhase("running");
      })
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setRestarting(false));
  };

  // Back to the start of the scenario, in the simulation only: the run
  // itself goes on (after a stop, "Run test again" starts it again)
  const restart = (at = 0) => {
    keepObstaclesBefore(at);
    setPaused(false);
    setFrom(at);
    setRun((r) => r + 1);
    setPhase("running");
  };

  // "Run from here" on a scenario: the simulation plays again from its
  // start (what came before stays done). A stopped run starts again first.
  const runFrom = (i: number) => {
    const at = scenarios[i]?.from ?? 0;
    // Not a handover: no "done, next" note for the jump
    lastIndex.current = i;
    if (experiment?.status === "stopped" || phase === "stopped") runAgain(at);
    else restart(at);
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

  // The scenarios of the plan on the simulation's clock, and the one playing
  const scenarioClock = telemetry?.samples.at(-1)?.t ?? 30;
  const scenarios = scenariosOf(plan, scenarioClock);
  const now = currentIndex(scenarios, replay.t);
  useEffect(() => {
    const before = lastIndex.current;
    lastIndex.current = now;
    if (now <= before) return;
    setHandover({ done: scenarios[before].title, next: scenarios[now].title });
    const hide = window.setTimeout(() => setHandover(null), 2800);
    return () => window.clearTimeout(hide);
    // Only a change of scenario shows the note
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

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
  const hours = (Date.parse(booking.window.end) - Date.parse(booking.window.start)) / 3_600_000;
  const controlsOn = running && phase === "running" && !restarting;
  // Stopped (by "Stop safely" or the director): the bar offers to run again
  const stopped = experiment.status === "stopped" || (phase === "stopped" && experiment.status !== "stopping" && !running);
  // The simulation timeline: the length of the scenario and its events
  const samples = telemetry?.samples ?? [];
  const total = samples.length ? samples[samples.length - 1].t : 30;
  const progress = Math.min(1, replay.t / total);
  // The scenario has played to its end: play becomes "replay"
  const finished = running && replay.t >= total;
  // "Run from here": while the run plays or once it is stopped, not mid-start or on the way out
  const canRerun = !restarting && !toResults && (running || stopped);
  const alarms = replay.events.filter((e) => e.severity === "alarm").length;
  // The end card: after the scenario's end or a stop, until closed
  const ending = finished || stopped;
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
  // The headsets following the run, on the VR switch so the VR part stays in
  // view (the live data column is closed); amber when one drops out
  const headsets = headsetsNow(replay.latest, headsetsBooked(booking));
  // What happened so far, to show under the scenario it happened in
  const happened = [
    ...replay.events.map((e) => ({
      t: e.t,
      kind: (e.severity === "alarm" ? "alarm" : "info") as keyof typeof CHECKPOINT,
      message: e.message,
    })),
    ...injected.map((e) => ({ t: e.t, kind: "obstacle" as const, message: e.message })),
  ].sort((a, b) => a.t - b.t);
  const scenario = scenarios[now];
  const doneCount = finished ? scenarios.length : now;
  const testName = plan?.name || experiment.name;

  return (
    <div className={`twin${details && !sidePos ? " twin--details" : ""}${camera ? " twin--camera" : ""}`} ref={root}>
      <div className="twin__view">
        <Suspense fallback={<div className="twin__loading">Loading the digital twin…</div>}>
          <TwinScene
            robotTarget={sofia?.robotPosition ?? null}
            robotSpeed={running && !paused ? (sofia?.robotSpeedMs ?? 0) : 0}
            alarm={replay.alarm !== null}
            obstacles={injected.map((e) => e.at)}
            coveredRight={details && !sidePos ? SIDE_COVER : 0}
            frozen={!running || paused || finished}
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
              <span className="run__name">{finished ? testName : scenario.title}</span>
              <span className={`run__time${finished ? " run__time--done" : paused && running ? " run__time--paused" : ""}`}>
                {finished ? (
                  <>
                    Completed · {scenarios.length} of {scenarios.length} scenarios
                  </>
                ) : stopped ? (
                  <>
                    Stopped safely · scenario {now + 1} of {scenarios.length}
                  </>
                ) : (
                  <>
                    {paused && running ? "Paused · " : ""}Scenario {now + 1} of {scenarios.length}{" "}
                    <span>
                      · {clock(Math.min(replay.t, total))} of {clock(total)}
                    </span>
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
              <h2 className="run__title">{testName}</h2>
              <p className="run__labs">{names.join(" + ")}</p>
            </div>
            <section className="run__scenarios" aria-label="Scenarios">
              <div className="run__label">
                <span>Scenarios</span>
                <span className="run__faint">
                  {doneCount} of {scenarios.length} done
                </span>
              </div>
              <div className="segs" aria-hidden="true">
                {scenarios.map((x) => (
                  <span key={x.id} className="segs__seg">
                    <span
                      className="segs__fill"
                      style={{ "--at": Math.max(0, Math.min(1, (replay.t - x.from) / (x.to - x.from))) } as CSSProperties}
                    />
                  </span>
                ))}
              </div>
              <ol className="steps">
                {scenarios.map((x, i) => {
                  const last = i === scenarios.length - 1;
                  const state = finished || i < now ? "done" : i > now ? "next" : stopped ? "stopped" : paused ? "paused" : "now";
                  const at = Math.max(0, Math.min(1, (replay.t - x.from) / (x.to - x.from)));
                  const events = happened.filter((e) => e.t >= x.from && (e.t < x.to || last));
                  return (
                    <li key={x.id} className={`step step--${state}`} aria-current={i === now && !finished ? "step" : undefined}>
                      <span className="step__mark" aria-hidden="true">
                        {state === "done" ? (
                          <Icon name="check" size={12} />
                        ) : state === "stopped" ? (
                          <Icon name="stop" size={11} />
                        ) : (
                          i + 1
                        )}
                      </span>
                      <div className="step__body">
                        <div className="step__top">
                          <span className="step__title">{x.title}</span>
                          <span className="step__meta">
                            {state === "now" || state === "paused" ? (
                              <span className={`step__tag step__tag--${state}`}>{state === "now" ? "Running" : "Paused"}</span>
                            ) : state === "stopped" ? (
                              <span className="step__tag step__tag--stopped">Stopped</span>
                            ) : (
                              <span className="step__len">{state === "done" ? "Done" : duration(x.seconds)}</span>
                            )}
                          </span>
                          {/* On hover (or focus): play the test again from here */}
                          <button
                            type="button"
                            className="step__rerun"
                            disabled={!canRerun}
                            aria-label={`Run the test again from "${x.title}"`}
                            onClick={() => runFrom(i)}
                          >
                            <Icon name="restart" size={14} /> Run from here
                          </button>
                        </div>
                        {(state === "now" || state === "paused") && (
                          <span className="step__bar" aria-hidden="true">
                            <span style={{ "--at": at } as CSSProperties} />
                          </span>
                        )}
                        {x.conditions.length > 0 && state !== "done" && (
                          <ul className="step__conds">
                            {x.conditions.map((c) => {
                              const on = (state === "now" || state === "paused") && replay.t >= c.from && replay.t < c.to;
                              const over = replay.t >= c.to;
                              return (
                                <li key={c.label + c.from} className={`step__cond${on ? " step__cond--on" : ""}`}>
                                  <Icon name={c.icon} size={12} /> {c.label}
                                  {on ? " · now" : over ? " · done" : ""}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {events.length > 0 && state !== "next" && (
                          <ul className="step__events">
                            {events.map((e) => (
                              <li key={`${e.t}-${e.message}`} className={`step__event step__event--${e.kind}`}>
                                <Icon name={CHECKPOINT[e.kind].icon} size={12} />
                                <span>{e.message}</span>
                                <time className="run__mono">{clock(e.t)}</time>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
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
        {handover && !headOpen && (
          <p className="run__handover" role="status" key={handover.next}>
            <Icon name="check" size={14} /> <span>{handover.done}</span> done · Next: <strong>{handover.next}</strong>
          </p>
        )}
      </header>

      {/* The view switch, top right: this page shows the simulation; VR
          explains how to follow the same run from a headset, and says how
          many headsets follow it */}
      <div className="views glass" role="group" aria-label="View">
        <button type="button" className="views__seg views__seg--on" aria-pressed="true">
          <Icon name="cube" size={16} /> Simulation
        </button>
        <button type="button" className="views__seg" aria-pressed="false" aria-haspopup="dialog" onClick={() => setVr(true)}>
          <Icon name="vr" size={16} />
          <span>
            View in VR
            {headsets && (
              <span className={`views__count${headsets.short ? " views__count--short" : ""}`}>
                {" · "}
                {headsetsText(headsets)}
              </span>
            )}
          </span>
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
                ? `Stopped during "${scenario.title}" (scenario ${now + 1} of ${scenarios.length}) at ${clock(Math.min(replay.t, total))}. Everything recorded so far is saved.`
                : `All ${count(scenarios.length, "scenario")} ran in ${clock(total)}. ${count(replay.events.length, "event")} recorded${
                    alarms ? `, ${count(alarms, "safety alarm")} handled` : ""
                  }.`}
            </p>
          </div>
          <div className="done__actions">
            <button type="button" className="btn" onClick={() => (stopped ? runAgain() : restart())} disabled={restarting || toResults}>
              <Icon name="restart" size={17} /> {restarting ? "Starting…" : "Run again"}
            </button>
            <button type="button" className="btn btn--primary" onClick={seeResults} disabled={toResults}>
              {toResults ? "Saving results…" : "View results"} <Icon name="arrowRight" size={17} />
            </button>
          </div>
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
          booking={booking}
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
          safely); the rest under "More" */}
      {!ending && (
        <div className="dock" role="toolbar" aria-label="Simulation controls">
          <div className="dock__group">
            <button
              type="button"
              className="dock__play has-tip"
              onClick={() => setPaused((p) => !p)}
              disabled={!controlsOn}
              aria-label={paused ? "Resume the simulation" : "Pause the simulation"}
            >
              <Icon name={paused ? "play" : "pause"} size={18} />
              <span className="tooltip" aria-hidden="true">
                {paused ? "Resume" : "Pause"}
              </span>
            </button>
            <button type="button" className="btn" onClick={() => setPhase("event")} disabled={!controlsOn || !obstacleOpen}>
              <Icon name="cone" /> Add an obstacle
            </button>
            {/* the safety action: always in reach, always red */}
            <button type="button" className="btn btn--danger" onClick={() => setPhase("stopping")} disabled={!controlsOn}>
              <Icon name="stop" /> Stop safely
            </button>
          </div>
          <span className="dock__sep" aria-hidden="true" />
          <div className="dock__group">
            <More
              items={[
                { icon: "restart" as IconName, label: "Restart simulation", disabled: !controlsOn, onSelect: () => restart() },
                { icon: "camera", label: "Robot camera", checked: camera, onSelect: () => setCamera((c) => !c) },
                { icon: full ? "exitFullscreen" : "fullscreen", label: full ? "Exit full screen" : "Full screen", onSelect: toggleFull },
              ]}
            />
          </div>
        </div>
      )}
      <VrModal open={vr} onClose={() => setVr(false)} experimentId={experiment.id} xrLab={xrLab} headsets={headsets} />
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
