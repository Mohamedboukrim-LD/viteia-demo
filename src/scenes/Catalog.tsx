import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../api/client";
import { EuMap } from "../components/EuMap";
import { photoOf } from "../data/look";
import { Icon } from "../components/icons";
import { LabCard } from "../components/LabCard";
import { TestbedFilters } from "../components/TestbedFilters";
import { TestbedMap } from "../components/TestbedMap";
import { filterByLatency, filterTestbeds, useDemoStore } from "../store/demoStore";
import "./Catalog.css";

/* Chapter 01 · Discover (Figma, page Ideas, direction C, screen 01). Map
   first: the map fills the scene, the filters are a sentence over it, the
   selected lab opens a photo card. Only the labs that match are on the map,
   as photo pins. The map is the 3D EU map (EuMap); the flat globe
   (TestbedMap) is used only when the 3D map cannot run. */
export function Catalog() {
  const navigate = useNavigate();
  const loadTestbeds = useDemoStore((s) => s.loadTestbeds);
  const testbeds = useDemoStore((s) => s.testbeds);
  const activeDomains = useDemoStore((s) => s.activeDomains);
  const selectedId = useDemoStore((s) => s.selectedTestbedId);
  const setSelectedId = useDemoStore((s) => s.setSelectedTestbedId);
  const theme = useDemoStore((s) => s.theme);
  const maxLatency = useDemoStore((s) => s.maxLatency);
  const visible = useMemo(() => filterByLatency(filterTestbeds(testbeds, activeDomains), maxLatency), [testbeds, activeDomains, maxLatency]);
  const total = testbeds.length;
  const [error, setError] = useState<string | null>(null);
  const [flat, setFlat] = useState(false);
  const consumeFocusOnArrival = useDemoStore((s) => s.consumeFocusOnArrival);
  const requestLabIds = useDemoStore((s) => s.requestLabIds);
  const toggleRequestLab = useDemoStore((s) => s.toggleRequestLab);
  const inRequest = requestLabIds.map((id) => testbeds.find((t) => t.id === id)).filter((t) => t !== undefined);

  // Arriving from "Create project": open the best match. Online labs that
  // offer the main need (the first filter) first, then the lowest delay.
  useEffect(() => {
    if (!visible.length || !consumeFocusOnArrival()) return;
    const main = activeDomains[0];
    const rank = (t: (typeof visible)[number]) => (main && !t.domains.includes(main) ? 1000 : 0) + (t.qos.maxLatencyMs ?? 999);
    const best = visible.filter((t) => t.status === "online").sort((a, b) => rank(a) - rank(b))[0];
    if (best) setSelectedId(best.id);
  }, [visible, activeDomains, consumeFocusOnArrival, setSelectedId]);

  // GET /testbeds, logged so scene 2's API panel shows it before the booking.
  // Runs again after a reset (R), which empties the catalogue.
  const loaded = total > 0;
  useEffect(() => {
    if (loaded) return;
    loadTestbeds().catch((e: unknown) => setError(errorMessage(e)));
  }, [loaded, loadTestbeds]);

  const selected = visible.find((t) => t.id === selectedId) ?? null;
  const step = (by: number) => {
    if (!selected || visible.length < 2) return;
    const i = visible.indexOf(selected);
    setSelectedId(visible[(i + by + visible.length) % visible.length].id);
  };

  return (
    <div className="discover">
      {error ? null : flat ? (
        <div className="discover__map">
          <TestbedMap testbeds={visible} highlightedId={selected?.id} onSelect={(t) => setSelectedId(t.id)} />
        </div>
      ) : (
        <EuMap
          testbeds={visible}
          highlightedId={selected?.id}
          addedIds={requestLabIds}
          onSelect={(t) => setSelectedId(t.id)}
          theme={theme}
          padding={{ top: 200, bottom: 110, left: 70, right: selected ? 440 : 90 }}
          onFail={() => setFlat(true)}
        />
      )}

      <header className="discover__head">
        <h1 className="title-xl">Which lab do you need?</h1>
        <TestbedFilters />
        {error && (
          <p role="alert" className="catalog__error">
            {error}
          </p>
        )}
      </header>

      {selected && (
        <div className="discover__card">
          <LabCard
            testbed={selected}
            onClose={() => setSelectedId(null)}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
            added={requestLabIds.includes(selected.id)}
            onToggleAdd={() => toggleRequestLab(selected.id)}
          />
        </div>
      )}

      {/* Results summary and the next step, together: how many labs match
          (the pins on the map), then the next step, which counts the labs in the request */}
      <div className={`discover__request glass${inRequest.length ? " discover__request--on" : ""}`} aria-live="polite">
        {loaded && (
          <span className="match">
            {visible.length === 0 ? "No labs found, try another filter" : visible.length === 1 ? "1 lab found" : `${visible.length} labs found`}
          </span>
        )}
        {/* One blue pill: the labs in the request (each removes itself on
            click) and the next step */}
        <span className={`go${inRequest.length ? " go--labs" : ""}`}>
          {inRequest.length > 0 && (
            <span className="go__labs" role="group" aria-label="Labs in your request">
              {inRequest.slice(0, 4).map((t) => {
                const photo = photoOf(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className="go__lab has-tip"
                    aria-label={`Remove ${t.name} from your request`}
                    onClick={() => toggleRequestLab(t.id)}
                  >
                    <span className="go__photo">
                      {photo ? <img src={photo} alt="" /> : <Icon name="globe" size={12} />}
                      <span className="go__x" aria-hidden="true">
                        <Icon name="x" size={13} />
                      </span>
                    </span>
                    <span className="tooltip" aria-hidden="true">
                      <strong>{t.name}</strong>
                      <span>Click to remove</span>
                    </span>
                  </button>
                );
              })}
              {inRequest.length > 4 && <span className="go__lab go__more">+{inRequest.length - 4}</span>}
            </span>
          )}
          <button type="button" className="btn btn--primary go__book" onClick={() => navigate("/request")}>
            {inRequest.length === 0 ? "Describe your test" : `Book ${inRequest.length === 1 ? "1 lab" : `${inRequest.length} labs`}`}
          </button>
        </span>
      </div>
    </div>
  );
}
