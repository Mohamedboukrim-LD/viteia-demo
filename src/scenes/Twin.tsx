import { Suspense, use, useEffect, useRef, useState, type ComponentProps } from "react";
import { api, errorMessage } from "../api/client";
import { tracked } from "../api/log";
import { ApiPanel } from "../components/ApiPanel";
import { twinSceneModule } from "../components/lazy";
import { Icon, type IconName } from "../components/icons";
import { TelemetryPanel } from "../components/TelemetryPanel";
import type { TwinScene as TwinSceneView } from "../components/TwinScene";
import { PHOTOS, clock } from "../data/look";
import {
  OBSTACLE_EVENT,
  OBSTACLE_POSITION,
  OBSTACLE_RUN_EXAMPLE,
  PROPOSAL,
  TWIN_TESTBED_ID,
  obstacleInjectedMessage,
} from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { useSettledExperiment } from "../store/useSettledExperiment";
import { mergeSamples } from "../telemetry/merge";
import { useReplay } from "../telemetry/useReplay";
import "./Twin.css";

type TwinSceneProps = ComponentProps<typeof TwinSceneView>;

const STATUS_LABEL: Record<string, string> = {
  starting: "Starting",
  running: "Running now",
  stopping: "Stopping safely",
  stopped: "Stopped",
  completed: "Completed",
};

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
  const obstacleEventId = useDemoStore((s) => s.obstacleEventId);
  const setObstacleEventId = useDemoStore((s) => s.setObstacleEventId);
  const testbeds = useDemoStore((s) => s.testbeds);
  const [error, setError] = useState<string | null>(null);
  const [injected, setInjected] = useState<{ t: number; message: string }[]>([]);
  // Pause holds the simulation clock (the run itself keeps its booking)
  const [paused, setPaused] = useState(false);
  // The details column (what's happening, how it's going, behind the
  // portal) folds away to leave the simulation alone
  const [details, setDetails] = useState(true);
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

  // Keyed on the id: storing a new status of the experiment must not run the
  // phase effects below again.
  const experimentId = experiment?.id;

  // One obstacle per run, while the scenario runs: the robot meets it at the
  // end of the scenario, so after the end it could not react any more.
  const obstacleOpen = !obstacleEventId && !replay.finished;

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
    const at = replay.t;
    // Samples up to here are already received; the reading replaces the rest
    // (`since` always, 0 included: this read is the reaction, not the run)
    const since = Math.floor(at);
    const telemetryPath = `/experiments/${experimentId}/telemetry?since=${since}`;
    tracked({ method: "POST", path: `/experiments/${experimentId}/events`, request: OBSTACLE_EVENT }, 202, () =>
      api.injectEvent(experimentId, OBSTACLE_EVENT),
    )
      .then((ack) => {
        if (cancelled) return;
        setInjected((list) => [...list, { t: at, message: obstacleInjectedMessage(ack.eventId) }]);
        return tracked({ method: "GET", path: telemetryPath }, 200, () =>
          api.getTelemetry(experimentId, since, OBSTACLE_RUN_EXAMPLE),
        ).then((batch) => {
          const replayed = useDemoStore.getState().telemetry;
          if (cancelled || !replayed) return;
          setTelemetry({ ...replayed, samples: mergeSamples(replayed.samples, batch.samples, since) });
          // The run has the obstacle once the reaction is in: a failed or
          // discarded reading leaves the results, and the button, as before
          setObstacleEventId(ack.eventId);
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
        if (useDemoStore.getState().obstacleEventId) {
          // The new run has no obstacle: read the telemetry again from the start
          setObstacleEventId(null);
          requestedFor.current = null;
          setTelemetry(null);
        }
        setRun((r) => r + 1);
        setPhase("running");
      })
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setRestarting(false));
  };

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
  const marks = [
    ...samples.flatMap((x) =>
      (x.events ?? []).map((e) => ({ t: x.t, kind: e.severity === "alarm" ? "alarm" : "info", label: e.type.replace(/-/g, " ") })),
    ),
    ...injected.map((e) => ({ t: e.t, kind: "obstacle", label: "obstacle added" })),
  ];

  return (
    <div className="twin" ref={root}>
      <div className="twin__view">
        <Suspense fallback={<div className="twin__loading">Loading the digital twin…</div>}>
          <TwinScene
            robotTarget={sofia?.robotPosition ?? null}
            robotSpeed={running && !paused ? (sofia?.robotSpeedMs ?? 0) : 0}
            alarm={replay.alarm !== null}
            obstacle={injected.length > 0}
            obstacleAt={OBSTACLE_POSITION}
            coveredRight={details ? SIDE_COVER : 0}
          />
        </Suspense>
      </div>

      <header className="twin__head">
        <div className="twin__card glass">
          <p className="twin__when">
            <span className={`twin__status twin__status--${paused && running ? "paused" : experiment.status}`}>
              {paused && running ? "Paused" : (STATUS_LABEL[experiment.status] ?? experiment.status)}
            </span>
            <span className="twin__clock">
              {clock(replay.t)} of {hours} h
            </span>
          </p>
          <h2 className="twin__name">{experiment.name}</h2>
          <p className="twin__meta">
            {names.join(" + ")} · <span className="twin__id">{experiment.id}</span>
          </p>
        <div className="timeline" aria-label={`Scenario time ${clock(replay.t)} of ${clock(total)}`}>
            <div className="timeline__track">
              <span className="timeline__fill" style={{ width: `${progress * 100}%` }} />
              {marks.map((m) => (
                <span
                  key={`${m.t}-${m.kind}-${m.label}`}
                  className={`timeline__mark timeline__mark--${m.kind} has-tip`}
                  style={{ left: `${Math.min(100, (m.t / total) * 100)}%` }}
                >
                  <span className="tooltip" role="tooltip">
                    <strong>{m.label[0].toUpperCase() + m.label.slice(1)}</strong>
                    <span>at {clock(m.t)}</span>
                  </span>
                </span>
              ))}
              <span className="timeline__head" style={{ left: `${progress * 100}%` }} />
            </div>
            <span className="timeline__time">
              {clock(Math.min(replay.t, total))} <span>/ {clock(total)}</span>
            </span>
          </div>

        </div>
        <p className="twin__legend glass">
          {running && <span className="key key--robot" />} Virtual world · {nameOf(TWIN_TESTBED_ID)}
        </p>
      </header>

      <div className={`twin__side${details ? "" : " twin__side--closed"}`} aria-hidden={!details} inert={!details}>
        <TelemetryPanel
          replay={replay}
          samples={telemetry?.samples ?? null}
          injected={injected}
          testbedNames={names}
          running={running}
        />
        <ApiPanel />
      </div>

      <figure className={`twin__camera glass${camera ? "" : " twin__camera--closed"}`} aria-hidden={!camera}>
        <img src={PHOTOS.tunnel} alt="" />
        <figcaption>
          {running && <span className="twin__rec" />}
          Robot camera{running ? " · live" : ""}
          {sofia?.latencyMs !== undefined && <span className="twin__camlat">{sofia.latencyMs} ms</span>}
        </figcaption>
      </figure>

      <div className="twin__controls glass">
        {stopped ? (
          <>
            <span className="twin__stopped">
              <Icon name="check" size={16} /> Stopped safely
            </span>
            <button type="button" className="btn btn--primary" onClick={runAgain} disabled={restarting}>
              <Icon name="play" /> {restarting ? "Starting…" : "Run again"}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="twin__play has-tip"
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
            <button type="button" className="btn btn--danger" onClick={() => setPhase("stopping")} disabled={!controlsOn}>
              <Icon name="stop" /> Stop safely
            </button>
          </>
        )}
        <span className="twin__sep" aria-hidden="true" />
        <Tool
          icon="camera"
          on={camera}
          label={camera ? "Hide robot camera" : "Show robot camera"}
          onClick={() => setCamera((c) => !c)}
        />
        <Tool
          icon="pulse"
          on={details}
          label={details ? "Hide live details" : "Show live details"}
          alert={!details && replay.alarm !== null}
          onClick={() => setDetails((d) => !d)}
        />
        <Tool icon={full ? "exitFullscreen" : "fullscreen"} on={full} label={full ? "Exit full screen" : "Full screen"} onClick={toggleFull} />
      </div>
      {error && (
        <p role="alert" className="twin__error">
          {error}
        </p>
      )}
    </div>
  );
}

/* A view tool in the controls bar: round icon button, tinted while on, with
   a tooltip above it (also on keyboard focus). */
function Tool({ icon, on, label, alert, onClick }: { icon: IconName; on: boolean; label: string; alert?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`twin__tool has-tip${on ? " twin__tool--on" : ""}`} aria-pressed={on} aria-label={label} onClick={onClick}>
      <Icon name={icon} size={18} />
      {alert && <span className="twin__alert-dot" aria-hidden="true" />}
      <span className="tooltip" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}
