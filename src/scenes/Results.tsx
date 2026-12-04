import { Suspense, use, useEffect, useRef, useState } from "react";
import { api, errorMessage, type ExperimentResults } from "../api/client";
import { tracked } from "../api/log";
import { ApiPanel } from "../components/ApiPanel";
import { apiDocsModule } from "../components/lazy";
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

function Big({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="results__big">
      <span className="results__value">
        {value}
        {unit && <small> {unit}</small>}
      </span>
      <span className="results__label">{label}</span>
    </div>
  );
}

export function Results() {
  const experiment = useDemoStore((s) => s.experiment);
  const testbeds = useDemoStore((s) => s.testbeds);
  const showDocs = useDemoStore((s) => s.showDocs);
  const [results, setResults] = useState<ExperimentResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestedFor = useRef<string | null>(null);

  const nameOf = (id: string) => testbeds.find((t) => t.id === id)?.name ?? id;

  // A stop still settling when this scene opens is followed here.
  useSettledExperiment(setError);

  // GET /experiments/{id}/results on entering the scene, once the experiment
  // is `stopped` or `completed`: before that the API answers 409.
  const ready = experiment?.status === "stopped" || experiment?.status === "completed";
  useEffect(() => {
    // The ref makes this run once even under StrictMode's double effect, so
    // the result must not be discarded on cleanup.
    if (!experiment || !ready || results || requestedFor.current === experiment.id) return;
    requestedFor.current = experiment.id;
    tracked({ method: "GET", path: `/experiments/${experiment.id}/results` }, 200, () =>
      api.getResults(experiment.id),
    )
      .then((r) => setResults(r))
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [experiment, ready, results]);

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

  return (
    <div className="results">
      <section className="results__main" aria-label="Results">
        <header className="results__header">
          <h2 className="results__name">{experiment.name}</h2>
          <p className="results__meta">
            {experiment.id} · {experiment.testbedIds.map(nameOf).join(" + ")}
          </p>
        </header>

        {error && <p role="alert" className="request__error">{error}</p>}
        {!ready && !error && (
          <p className="placeholder">
            {experiment.status === "stopping"
              ? "Waiting for every testbed to confirm the stop…"
              : `Results are available once the experiment is stopped; it is ${experiment.status}.`}
          </p>
        )}

        {results && (
          <>
            <div className="results__bigs">
              <Big label="Average latency" value={results.metrics.avgLatencyMs} unit="ms" />
              <Big label="Availability" value={results.metrics.availabilityPct} unit="%" />
              <Big label="Events detected" value={results.metrics.eventsDetected} />
              <Big label="Requested QoS" value={results.qosMet ? "met" : "not met"} />
            </div>

            <table className="results__table">
              <caption>Per testbed</caption>
              <thead>
                <tr>
                  <th scope="col">Testbed</th>
                  <th scope="col">Avg latency</th>
                  <th scope="col">Availability</th>
                  <th scope="col">Events</th>
                </tr>
              </thead>
              <tbody>
                {results.perTestbed.map((r) => (
                  <tr key={r.testbedId}>
                    <th scope="row">{nameOf(r.testbedId)}</th>
                    <td>{r.avgLatencyMs} ms</td>
                    <td>{r.availabilityPct} %</td>
                    <td>{r.eventsDetected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {total > 0 && (
          <div className="results__conformance" aria-label="Conformance">
            <span className="results__value">
              {passed}/{total}
            </span>
            <span className="results__label">
              Conformance test suite, passed by {used.length === 1 ? "the testbed" : `each of the ${used.length} testbeds`} used.
              Any testbed that passes it joins the network.
            </span>
          </div>
        )}
      </section>

      <div className="results__side">
        {showDocs ? (
          <Suspense fallback={<p className="placeholder">Loading the API documentation…</p>}>
            <ApiDocs />
          </Suspense>
        ) : (
          <ApiPanel />
        )}
      </div>
    </div>
  );
}
