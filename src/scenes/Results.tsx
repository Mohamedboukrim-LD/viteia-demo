import { Suspense, use, useEffect, useRef, useState } from "react";
import { api, errorMessage, type ExperimentResults } from "../api/client";
import { tracked } from "../api/log";
import { DelayChart } from "../components/DelayChart";
import { Icon, type IconName } from "../components/icons";
import { apiDocsModule } from "../components/lazy";
import { clock, countryName } from "../data/look";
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

/* One figure of the run, next to its target: an icon tile and a label as in
   the plan's rows, the value large, the target and its verdict under it */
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
      <p className="kpi__head">
        <span className="kpi__icon">
          <Icon name={icon} size={18} />
        </span>
        <span className="kpi__label">{label}</span>
      </p>
      <p className="kpi__value">
        {value}
        <small> {unit}</small>
      </p>
      <p className="kpi__target">{target}</p>
    </div>
  );
}

function longDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/* Length of the run, in whole minutes */
function minutes(window: { start: string; end: string }) {
  return Math.max(1, Math.round((Date.parse(window.end) - Date.parse(window.start)) / 60000));
}

export function Results() {
  const experiment = useDemoStore((s) => s.experiment);
  const testbeds = useDemoStore((s) => s.testbeds);
  // The booking the run is judged against: from the plan, or the scripted one
  const booking = useDemoStore((s) => s.proposal) ?? PROPOSAL;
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
  const maxLatency = booking.qos?.maxLatencyMs;
  const minFrameRate = booking.qos?.minFrameRate;
  const m = results?.metrics;
  const latencyMet = m && maxLatency != null ? m.avgLatencyMs <= maxLatency : undefined;
  const fpsMet = m?.avgFrameRate != null && minFrameRate != null ? Math.round(m.avgFrameRate) >= minFrameRate : undefined;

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
      : `, robot stopped safely${stops.length === 1 ? "" : stops.length === 2 ? " twice" : ` ${stops.length} times`}`;
  const xr = experiment.testbedIds.find((id) => id !== TWIN_TESTBED_ID);

  return (
    <div className="results">
      {/* Full width: the verdict, and the report to take away on the right */}
      <header className="results__head">
        <h1 className="title-xl">
          {!results ? "Your results" : results.qosMet ? "Your test passed" : "Your test needs attention"}
        </h1>
        {results && m && (
          /* Drawn, without a function in the prototype */
          <div className="results__actions">
            <span className="btn">
              <Icon name="share" /> Share
            </span>
            <span className="btn btn--primary">
              <Icon name="download" /> Download report (PDF)
            </span>
          </div>
        )}
      </header>

      {error && <p role="alert" className="request__error results__full">{error}</p>}
      {!ready && !error && (
        <p className="results__wait results__full card">
          {experiment.status === "stopping"
            ? "Waiting for every lab to confirm the stop…"
            : `Results are ready once the test is stopped; it is ${experiment.status}.`}
        </p>
      )}

      {results && m && (
        <>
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
              icon="vr"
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

        <section className="chart card" aria-label="Delay during the run">
          <header className="chart__head">
            <div className="chart__name">
              <h2 className="chart__title">Delay during the run</h2>
              {/* How to read the chart, on hover or focus */}
              <button type="button" className="chart__info has-tip" aria-label="How to read this chart" aria-describedby="chart-help">
                <Icon name="info" size={18} />
                <span id="chart-help" role="tooltip" className="tooltip chart__help">
                  <strong>How to read this chart</strong>
                  <span>Each line is one lab: how long a command took to reach it, second by second.</span>
                  <span>Lower is better. Under the dashed line, the target of your booking is met.</span>
                  <span>Hover the chart to see the exact values at any moment.</span>
                </span>
              </button>
            </div>
            <p className="chart__legend">
              <span>
                <span className="chart__key chart__key--main" /> {nameOf(TWIN_TESTBED_ID)}
              </span>
              {xr && (
                <span>
                  <span className="chart__key chart__key--other" /> {nameOf(xr)}
                </span>
              )}
              {maxLatency != null && (
                <span>
                  <span className="chart__key chart__key--target" /> Target {maxLatency} ms
                </span>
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
              <Icon name="warning" size={16} />
              <span>
                <strong>At {clock(firstAlarm.t)}</strong> {firstAlarm.message}.{alarmStop && <> {alarmStop.message}.</>}
              </span>
            </p>
          )}
          {obstacle && (
            <p className="chart__note">
              <Icon name="cone" size={16} />
              <span>
                <strong>At {clock(obstacle.t)}</strong> {obstacle.message}.{obstacleStop && <> {obstacleStop.message}.</>}
              </span>
            </p>
          )}
        </section>

          {/* Beside the chart: the run itself */}
          <aside className="details card" aria-labelledby="details-title">
            <header className="details__head">
              <h2 id="details-title" className="chart__title">
                Run details
              </h2>
              <span className="details__id">{experiment.id}</span>
            </header>

            <div className="details__when">
              <span className="details__icon">
                <Icon name="calendar" />
              </span>
              <span>
                <strong>{longDay(results.window.start)}</strong>
                <small>
                  {time(results.window.start)} – {time(results.window.end)} UTC · {minutes(results.window)} min
                </small>
              </span>
            </div>

            <div className="details__group">
              <p className="label">Labs</p>
              <ul className="details__labs">
                {results.perTestbed.map((r) => {
                  const t = testbeds.find((x) => x.id === r.testbedId);
                  return (
                    <li key={r.testbedId}>
                      <span className="details__icon">
                        <Icon name={t?.domains.includes("robotics") ? "robot" : "antenna"} />
                      </span>
                      <span>
                        <strong>{nameOf(r.testbedId)}</strong>
                        {t && <small>{countryName(t.location.country)}</small>}
                      </span>
                      <span className="details__nums">
                        <strong>{r.avgLatencyMs} ms</strong>
                        <small>{r.availabilityPct} % available</small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {total > 0 && (
              <div className="details__group">
                <p className="label">Conformance</p>
                <div className="details__row">
                  <span className={`details__icon details__icon--${passed === total ? "ok" : "warn"}`}>
                    <Icon name={passed === total ? "seal" : "warning"} />
                  </span>
                  <span>
                    <strong>
                      {passed} of {total} checks passed
                    </strong>
                    <small>
                      On {used.length === 1 ? "the lab" : used.length === 2 ? "both labs" : `all ${used.length} labs`}
                    </small>
                  </span>
                  <span className={`badge badge--${passed === total ? "ok" : "warn"}`}>
                    {passed === total ? "Passed" : "Review"}
                  </span>
                </div>
              </div>
            )}
          </aside>
        </>
      )}

      {/* The documentation step: the API documentation as a sheet over the scene */}
      {showDocs && (
        <div className="results__docs" role="dialog" aria-label="API documentation">
          <button type="button" className="close-btn results__docs-close" aria-label="Close the API documentation" onClick={() => setShowDocs(false)}>
            <Icon name="x" size={16} />
          </button>
          <Suspense fallback={<p className="placeholder">Loading the API documentation…</p>}>
            <ApiDocs />
          </Suspense>
        </div>
      )}
    </div>
  );
}
