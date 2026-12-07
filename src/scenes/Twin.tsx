import { Suspense, use, useEffect, useRef, useState, type ComponentProps } from "react";
import { api, errorMessage } from "../api/client";
import { tracked } from "../api/log";
import { ApiPanel } from "../components/ApiPanel";
import { twinSceneModule } from "../components/lazy";
import { Icon } from "../components/icons";
import { TelemetryPanel } from "../components/TelemetryPanel";
import type { TwinScene as TwinSceneView } from "../components/TwinScene";
import { PHOTOS, clock } from "../data/look";
import { OBSTACLE_EVENT, OBSTACLE_POSITION, PROPOSAL, TWIN_TESTBED_ID, obstacleInjectedMessage } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { useSettledExperiment } from "../store/useSettledExperiment";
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
  const requestedFor = useRef<string | null>(null);

  const nameOf = (id: string) => testbeds.find((t) => t.id === id)?.name ?? id;
  const running = experiment?.status === "running";
  const replay = useReplay(telemetry?.samples ?? null, running);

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
  const controlsOn = running && phase === "running";

  return (
    <div className="twin">
      <div className="twin__view">
        <Suspense fallback={<div className="twin__loading">Loading the digital twin…</div>}>
          <TwinScene
            robotTarget={sofia?.robotPosition ?? null}
            robotSpeed={running ? (sofia?.robotSpeedMs ?? 0) : 0}
            alarm={replay.alarm !== null}
            obstacle={injected.length > 0}
            obstacleAt={OBSTACLE_POSITION}
          />
        </Suspense>
      </div>

      <header className="twin__head">
        <div className="twin__card glass">
          <p className="twin__when">
            <span className={`twin__status twin__status--${experiment.status}`}>{STATUS_LABEL[experiment.status] ?? experiment.status}</span>
            <span className="twin__clock">
              {clock(replay.t)} of {hours} h
            </span>
          </p>
          <h2 className="twin__name">{experiment.name}</h2>
          <p className="twin__meta">
            {names.join(" + ")} · <span className="twin__id">{experiment.id}</span>
          </p>
        </div>
        <p className="twin__legend glass">
          {running && <span className="key key--robot" />} Virtual world · {nameOf(TWIN_TESTBED_ID)}
        </p>
      </header>

      {/* The 3D view is the one shown; the robot camera and the VR view are drawn only */}
      <div className="twin__views glass" aria-label="View">
        <span className="twin__viewbtn twin__viewbtn--on">3D</span>
        <span className="twin__viewbtn">Robot camera</span>
        <span className="twin__viewbtn">VR</span>
      </div>

      <div className="twin__side">
        <TelemetryPanel
          replay={replay}
          samples={telemetry?.samples ?? null}
          injected={injected}
          testbedNames={names}
          running={running}
        />
        <ApiPanel />
      </div>

      <figure className="twin__camera glass">
        <img src={PHOTOS.tunnel} alt="" />
        <figcaption>
          {running && <span className="twin__rec" />}
          Robot camera{running ? " · live" : ""}
          {sofia?.latencyMs !== undefined && <span className="twin__camlat">{sofia.latencyMs} ms</span>}
        </figcaption>
      </figure>

      <div className="twin__controls glass">
        <button type="button" className="btn" onClick={() => setPhase("event")} disabled={!controlsOn}>
          <Icon name="cone" /> Add an obstacle
        </button>
        <span className="btn btn--ghost">
          <Icon name="pause" /> Pause
        </span>
        <button type="button" className="btn btn--danger" onClick={() => setPhase("stopping")} disabled={!controlsOn}>
          <Icon name="stop" /> Stop safely
        </button>
      </div>
      {error && (
        <p role="alert" className="twin__error">
          {error}
        </p>
      )}
    </div>
  );
}
