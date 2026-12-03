import { Suspense, use, useEffect, useRef, useState, type ComponentProps } from "react";
import { api, errorMessage } from "../api/client";
import { settle } from "../api/settle";
import { tracked } from "../api/log";
import { ApiPanel } from "../components/ApiPanel";
import { twinSceneModule } from "../components/lazy";
import { TelemetryPanel } from "../components/TelemetryPanel";
import type { TwinScene as TwinSceneView } from "../components/TwinScene";
import { OBSTACLE_EVENT } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { useReplay } from "../telemetry/useReplay";
import "./Twin.css";

type TwinSceneProps = ComponentProps<typeof TwinSceneView>;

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
  const setExperiment = useDemoStore((s) => s.setExperiment);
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
          { t: replay.t, message: `Obstacle injected at ${OBSTACLE_EVENT.payload?.location} (${ack.eventId})` },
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
        if (cancelled) return null;
        // 202 gives `stopping`, shown at once; `stopped` arrives as a status change.
        setExperiment(stopping);
        return settle(stopping, { isCancelled: () => cancelled }).catch((e: unknown) => {
          // The stop was accepted: do not offer to stop again.
          if (!cancelled) setError(errorMessage(e));
          return stopping;
        });
      })
      .then((settled) => {
        if (cancelled || !settled) return;
        setExperiment(settled);
        if (settled.status === "failed") {
          setError(`Experiment ${settled.id} failed to stop: a testbed did not confirm.`);
        }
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
  }, [phase, experimentId, setExperiment, setPhase]);

  if (!experiment) {
    return (
      <div className="placeholder">
        <p>No experiment is running.</p>
        <p>Start one from the request scene, or press R to restart the demo.</p>
      </div>
    );
  }

  const sofia = replay.latest["tb-sofia-robotics"]?.metrics;

  return (
    <div className="twin">
      <section className="twin__main" aria-label="Experiment">
        <header className="twin__header">
          <div>
            <h2 className="twin__name">{experiment.name}</h2>
            <p className="twin__meta">
              {experiment.id} · booking {experiment.bookingId} · {experiment.testbedIds.map(nameOf).join(" + ")}
            </p>
          </div>
          <span className={`twin__status twin__status--${experiment.status}`}>{experiment.status}</span>
        </header>

        <Suspense fallback={<div className="twin__loading">Loading the digital twin…</div>}>
          <TwinScene
            robotTarget={sofia?.robotPosition ?? null}
            robotSpeed={running ? (sofia?.robotSpeedMs ?? 0) : 0}
            alarm={replay.alarm !== null}
            obstacle={injected.length > 0}
          />
        </Suspense>

        <div className="twin__controls">
          <button type="button" className="btn" onClick={() => setPhase("event")} disabled={!running || phase !== "running"}>
            Inject obstacle in the tunnel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setPhase("stopping")}
            disabled={!running || phase !== "running"}
          >
            Stop the experiment
          </button>
        </div>
        {error && <p role="alert" className="request__error">{error}</p>}
      </section>

      <div className="twin__side">
        <TelemetryPanel replay={replay} injected={injected} testbedIds={experiment.testbedIds} nameOf={nameOf} />
        <ApiPanel />
      </div>
    </div>
  );
}
