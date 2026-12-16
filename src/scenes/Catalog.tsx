import { useEffect, useMemo, useRef, useState } from "react";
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
   first: the map fills the scene, the filters are a search bar over it, the
   selected lab opens a photo card. Only the labs that match are on the map,
   as photo pins. The map is the 3D EU map (EuMap); the flat globe
   (TestbedMap) is used only when the 3D map cannot run. */
/* A round arrow in the bar; its tooltip names the keyboard shortcut */
function StepButton({ dir, onClick }: { dir: "prev" | "next"; onClick: () => void }) {
  const prev = dir === "prev";
  return (
    <button type="button" className="stepper__btn has-tip" aria-label={prev ? "Previous lab" : "Next lab"} onClick={onClick}>
      <Icon name={prev ? "caretLeft" : "caretRight"} size={16} />
      <span className="tooltip" aria-hidden="true">
        <strong>{prev ? "Previous lab" : "Next lab"}</strong>
        <span>Press {prev ? "←" : "→"}</span>
      </span>
    </button>
  );
}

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
  const position = selected ? visible.indexOf(selected) : -1;

  // Previous / next lab, wrapping round. With no lab open, "next" opens the
  // first one and "previous" the last.
  const step = (by: number) => {
    if (visible.length < 2) return;
    const next = position < 0 ? (by > 0 ? 0 : visible.length - 1) : (position + by + visible.length) % visible.length;
    setSelectedId(visible[next].id);
  };

  // Left and right arrow keys browse the labs too, unless the keys belong to
  // something else: a text field, an open menu, or the map itself (it pans).
  // The handler reads the latest `step`, so the listener is added once.
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable], .menu, .maplibregl-canvas")) return;
      e.preventDefault();
      stepRef.current(e.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
            added={requestLabIds.includes(selected.id)}
            onToggleAdd={() => toggleRequestLab(selected.id)}
          />
        </div>
      )}

      {/* Browsing and the next step, together: where you are among the labs
          that match (the pins on the map), with previous and next, then the
          next step, which counts the labs in the request */}
      <div className={`discover__request glass${inRequest.length ? " discover__request--on" : ""}`}>
        {loaded && (
          <div className="stepper" role="group" aria-label="Browse labs">
            {visible.length > 1 && <StepButton dir="prev" onClick={() => step(-1)} />}
            <span className="match" key={selected?.id ?? "none"} aria-live="polite">
              {visible.length === 0
                ? "No labs found, try another filter"
                : selected && visible.length > 1
                  ? `Lab ${position + 1} of ${visible.length}`
                  : visible.length === 1
                    ? "1 lab found"
                    : `${visible.length} labs found`}
            </span>
            {visible.length > 1 && <StepButton dir="next" onClick={() => step(1)} />}
          </div>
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
          {/* Book opens once a lab is in the request */}
          <button
            type="button"
            className="btn btn--primary go__book"
            disabled={inRequest.length === 0}
            onClick={() => navigate("/request")}
          >
            {inRequest.length === 0 ? "Add a lab to continue" : `Continue with ${inRequest.length === 1 ? "1 lab" : `${inRequest.length} labs`}`}
          </button>
        </span>
      </div>
    </div>
  );
}
