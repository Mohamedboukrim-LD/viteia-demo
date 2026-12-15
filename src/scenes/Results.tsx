import { Suspense, use, useEffect, useRef, useState } from "react";
import { api, errorMessage, type ExperimentResults } from "../api/client";
import { tracked } from "../api/log";
import { ApiPanel } from "../components/ApiPanel";
import { BrandMark } from "../components/BrandMark";
import { DelayChart } from "../components/DelayChart";
import { Icon, type IconName } from "../components/icons";
import { apiDocsModule } from "../components/lazy";
import { Chapter } from "../components/Shell";
import { PHOTOS, clock } from "../data/look";
import { OBSTACLE_RUN_EXAMPLE, PROPOSAL, TWIN_TESTBED_ID } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { useSettledExperiment } from "../store/useSettledExperiment";
import "./Results.css";

// Swagger UI is heavy: it is split out of the main bundle, downloaded when
// this scene opens and shown at the documentation step.
function ApiDocs() {
  const Docs = apiDocsModule.loaded()?.default;
  return Docs ? <Docs /> : <ApiDocsLoading />;
}

// Only if the step comes before the download has finished. A component of
// its own, so the one that suspends on use() also calls it when it resumes.
function ApiDocsLoading() {
  const { default: Docs } = use(apiDocsModule.preload());
  return <Docs />;
}

function Kpi({ icon, label, value, unit, target, met }: {
  icon: IconName;
  label: string;
  value: number | string;
  unit: string;
  target: string;
  met?: boolean;
}) {
  return (
    <div className={`kpi card${met === false ? " kpi--warn" : ""}`}>
      <p className="kpi__label">
        <Icon name={icon} size={16} /> {label}
      </p>
      <p className="kpi__value">
        {value}
        <small> {unit}</small>
      </p>
      <p className="kpi__target">
        {target}
        {met !== undefined && (
          <span className={`badge badge--${met ? "ok" : "warn"}`}>
            <Icon name={met ? "check" : "warning"} size={12} /> {met ? "Met" : "Improve"}
          </span>
        )}
      </p>
    </div>
  );
}

/* How the robot kept people and itself safe, from the stops in the results */
function safetySentence(afterAlarm: boolean, beforeObstacle: boolean) {
  if (afterAlarm && beforeObstacle)
    return "The robot stopped safely when a worker came too close, and before the obstacle you added.";
  if (afterAlarm) return "When a worker came too close, the robot stopped safely.";
  if (beforeObstacle) return "The robot stopped safely before the obstacle you added.";
  return null;
}

function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function Results() {
  const experiment = useDemoStore((s) => s.experiment);
  const testbeds = useDemoStore((s) => s.testbeds);
  const showDocs = useDemoStore((s) => s.showDocs);
  const setShowDocs = useDemoStore((s) => s.setShowDocs);
  const telemetry = useDemoStore((s) => s.telemetry);
  const obstacleEventId = useDemoStore((s) => s.obstacleEventId);
  const [results, setResults] = useState<ExperimentResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestedFor = useRef<string | null>(null);

  const nameOf = (id: string) => testbeds.find((t) => t.id === id)?.name ?? id;

  // A stop still settling when this scene opens is followed here.
  useSettledExperiment(setError);

  // GET /experiments/{id}/results on entering the scene, once the experiment
  // is `stopped` or `completed`: before that the API answers 409. The results
  // are those of the run as it went: with the obstacle if one was added.
  const ready = experiment?.status === "stopped" || experiment?.status === "completed";
  useEffect(() => {
    // The ref makes this run once even under StrictMode's double effect, so
    // the result must not be discarded on cleanup.
    if (!experiment || !ready || results || requestedFor.current === experiment.id) return;
    requestedFor.current = experiment.id;
    tracked({ method: "GET", path: `/experiments/${experiment.id}/results` }, 200, () =>
      api.getResults(experiment.id, obstacleEventId ? OBSTACLE_RUN_EXAMPLE : undefined),
    )
      .then((r) => setResults(r))
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [experiment, ready, results, obstacleEventId]);

  // The documentation sheet closes on Escape (and its button)
  useEffect(() => {
    if (!showDocs) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowDocs(false);
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [showDocs, setShowDocs]);

  // Preload the documentation, so its step shows it without a loading state.
  // A failure here is ignored: the step asks again and shows its fallback.
  useEffect(() => {
    apiDocsModule.preload().catch(() => undefined);
  }, []);

  if (!experiment) {
    return (
      <div className="placeholder">
        <p>No experiment to report on.</p>
        <p>Press R to restart the demo.</p>
      </div>
    );
  }

  // Conformance of the testbeds used, from the catalogue (tranche 1).
  // The suite is the same for every testbed: show it once, with the lowest score.
  const used = testbeds.filter((t) => experiment.testbedIds.includes(t.id) && t.conformance);
  const total = used.length ? Math.max(...used.map((t) => t.conformance?.total ?? 0)) : 0;
  const passed = used.length ? Math.min(...used.map((t) => t.conformance?.passed ?? 0)) : 0;

  // The targets of the booking, judged at the precision they are shown with.
  const maxLatency = PROPOSAL.qos?.maxLatencyMs;
  const minFrameRate = PROPOSAL.qos?.minFrameRate;
  const m = results?.metrics;
  const latencyMet = m && maxLatency != null ? m.avgLatencyMs <= maxLatency : undefined;
  const fpsMet = m?.avgFrameRate != null && minFrameRate != null ? Math.round(m.avgFrameRate) >= minFrameRate : undefined;
  const targets = [latencyMet, fpsMet].filter((v) => v !== undefined);
  const metCount = targets.filter(Boolean).length;

  const events = results?.events ?? [];
  const alarms = events.filter((e) => e.severity === "alarm");
  const stops = events.filter((e) => e.type === "robot-stopped");
  const firstAlarm = alarms[0];
  // The stop after the obstacle the user added, and the one after the first
  // alarm (a person too close)
  const obstacle = events.find((e) => e.type === "obstacle-detected");
  const obstacleStop = obstacle && stops.find((e) => e.t >= obstacle.t);
  const alarmStop = firstAlarm && stops.find((e) => e.t >= firstAlarm.t && e !== obstacleStop);
  const stopsText =
    stops.length === 0
      ? ""
      : ` · robot stopped safely${stops.length === 1 ? "" : stops.length === 2 ? " twice" : ` ${stops.length} times`}`;
  const xr = experiment.testbedIds.find((id) => id !== TWIN_TESTBED_ID);

  return (
    <div className="results">
      <header className="results__head">
        <Chapter path="/results">
          Run {experiment.id}
          {results && <> · {day(results.window.start)}</>}
        </Chapter>
        {/* Drawn, without a function in the prototype */}
        <div className="results__actions">
          <span className="btn btn--ghost">
            <Icon name="share" /> Share with your team
          </span>
          <span className="btn">
            <Icon name="download" /> Download report (PDF)
          </span>
        </div>
      </header>

      {error && <p role="alert" className="request__error">{error}</p>}
      {!ready && !error && (
        <p className="placeholder">
          {experiment.status === "stopping"
            ? "Waiting for every testbed to confirm the stop…"
            : `Results are available once the experiment is stopped; it is ${experiment.status}.`}
        </p>
      )}
      {/* Before the results (a stop still settling, a failed read): the
          calls so far stay in sight */}
      {!(results && m) && (
        <div className="results__side results__side--alone">
          <ApiPanel />
        </div>
      )}

      {results && m && (
        <>
          <div className="results__top">
            <section className="verdict card" aria-label="Verdict">
              <span className={`badge badge--${results.qosMet ? "ok" : "warn"}`}>
                <Icon name={results.qosMet ? "check" : "warning"} size={12} /> {results.qosMet ? "Passed" : "Needs attention"}
              </span>
              <h2 className="verdict__title">{results.qosMet ? "Your run met every target." : "Your run missed a target."}</h2>
              <p className="verdict__text">
                {metCount} of {targets.length} targets met.{" "}
                {results.qosMet
                  ? "Both labs held the guarantees of your booking."
                  : "The figures below show which one to improve."}{" "}
                {safetySentence(Boolean(alarmStop), Boolean(obstacleStop))}
              </p>
            </section>

            <div className="results__photo">
              <img src={PHOTOS.sofiaRobot} alt="" />
            </div>

            <section className="verified" aria-label="Verified by Viteia">
              <header className="verified__head">
                <span className="verified__mark">
                  <BrandMark size={26} />
                </span>
                <span>
                  <span className="verified__tag">Viteia verified</span>
                  <strong className="verified__name">{experiment.name}</strong>
                </span>
              </header>
              <dl className="verified__rows">
                {results.perTestbed.map((r) => (
                  <div key={r.testbedId}>
                    <dt>{nameOf(r.testbedId)}</dt>
                    <dd>
                      {r.avgLatencyMs} ms · {r.availabilityPct} %
                    </dd>
                  </div>
                ))}
                {total > 0 && (
                  <div>
                    <dt>Conformance</dt>
                    <dd>
                      {passed}/{total} · {used.length === 1 ? "the lab" : used.length === 2 ? "both labs" : `all ${used.length} labs`}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          </div>

          <div className="results__kpis">
            <Kpi
              icon="wifi"
              label="Network delay"
              value={m.avgLatencyMs}
              unit="ms"
              target={maxLatency != null ? `Target: under ${maxLatency} ms` : "Average of both labs"}
              met={latencyMet}
            />
            {m.avgFrameRate != null && (
              <Kpi
                icon="headset"
                label="VR smoothness"
                value={Math.round(m.avgFrameRate)}
                unit="fps"
                target={minFrameRate != null ? `Target: ${minFrameRate} fps` : "Average"}
                met={fpsMet}
              />
            )}
            <Kpi icon="gauge" label="Availability" value={m.availabilityPct} unit="%" target="Across both labs" />
            <Kpi
              icon="shield"
              label="Safety events"
              value={m.eventsDetected}
              unit="detected"
              target={`${alarms.length} ${alarms.length === 1 ? "alarm" : "alarms"}${stopsText}`}
            />
          </div>

          <div className="results__bottom">
            <section className="chart card" aria-label="Delay during the run">
              <header className="chart__head">
                <h2 className="chart__title">Delay during the run</h2>
                <p className="chart__legend">
                  <span className="chart__key chart__key--main" /> {nameOf(TWIN_TESTBED_ID)}
                  {xr && (
                    <>
                      <span className="chart__key chart__key--other" /> {nameOf(xr)}
                    </>
                  )}
                  {maxLatency != null && (
                    <>
                      <span className="chart__key chart__key--target" /> Target {maxLatency} ms
                    </>
                  )}
                </p>
              </header>
              {telemetry && (
                <DelayChart
                  samples={telemetry.samples}
                  series={[TWIN_TESTBED_ID, ...(xr ? [xr] : [])].map((id) => ({ id, name: nameOf(id) }))}
                  targetMs={maxLatency ?? undefined}
                  alarms={alarms.map((e) => e.t)}
                />
              )}
              {firstAlarm && (
                <p className="chart__note">
                  <Icon name="warning" size={16} /> At {clock(firstAlarm.t)}: {firstAlarm.message}.
                  {alarmStop && <> {alarmStop.message}.</>}
                </p>
              )}
              {obstacle && (
                <p className="chart__note">
                  <Icon name="cone" size={16} /> At {clock(obstacle.t)}: {obstacle.message}.
                  {obstacleStop && <> {obstacleStop.message}.</>}
                </p>
              )}
            </section>

            <div className="results__side">
              <section className="next card" aria-label="What happens next">
                <h2 className="next__title">What happens next</h2>
                <ol className="next__steps">
                  <li className="next__step next__step--current">
                    <span className="next__icon">
                      <Icon name="people" size={18} />
                    </span>
                    <span>
                      <strong>Technical Advisory Board review</strong>
                      <small>The Board checks these results</small>
                    </span>
                  </li>
                </ol>
              </section>
              <ApiPanel />
            </div>
          </div>
        </>
      )}

      {/* The documentation step: the API documentation as a sheet over the scene */}
      {showDocs && (
        <div className="results__docs" role="dialog" aria-label="API documentation">
          <button type="button" className="icon-btn results__docs-close" aria-label="Close the API documentation" onClick={() => setShowDocs(false)}>
            <Icon name="x" size={18} />
          </button>
          <Suspense fallback={<p className="placeholder">Loading the API documentation…</p>}>
            <ApiDocs />
          </Suspense>
        </div>
      )}
    </div>
  );
}
