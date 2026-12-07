import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../api/client";
import { Icon } from "../components/icons";
import { LabCard } from "../components/LabCard";
import { Chapter } from "../components/Shell";
import { TestbedFilters } from "../components/TestbedFilters";
import { TestbedList } from "../components/TestbedList";
import { TestbedMap } from "../components/TestbedMap";
import { initials } from "../data/look";
import { filterTestbeds, useDemoStore } from "../store/demoStore";
import "./Catalog.css";

/* Chapter 01 · Discover (Figma, page Ideas, direction C, screen 01). Map
   first: the globe fills the scene, the filters are a sentence over it, the
   selected lab opens a photo card, the other labs sit in a photo strip. The
   search, the map controls and the request count are drawn, without a
   function; the half-moon button switches between the dark theme (default)
   and the light one. */
export function Catalog() {
  const navigate = useNavigate();
  const loadTestbeds = useDemoStore((s) => s.loadTestbeds);
  const testbeds = useDemoStore((s) => s.testbeds);
  const activeDomains = useDemoStore((s) => s.activeDomains);
  const selectedId = useDemoStore((s) => s.selectedTestbedId);
  const setSelectedId = useDemoStore((s) => s.setSelectedTestbedId);
  const theme = useDemoStore((s) => s.theme);
  const setTheme = useDemoStore((s) => s.setTheme);
  const principal = useDemoStore((s) => s.principal);
  const visible = useMemo(() => filterTestbeds(testbeds, activeDomains), [testbeds, activeDomains]);
  const total = testbeds.length;
  const [error, setError] = useState<string | null>(null);

  // GET /testbeds, logged so scene 2's API panel shows it before the booking.
  // Runs again after a reset (R), which empties the catalogue.
  const loaded = total > 0;
  useEffect(() => {
    if (loaded) return;
    loadTestbeds().catch((e: unknown) => setError(errorMessage(e)));
  }, [loaded, loadTestbeds]);

  const selected = visible.find((t) => t.id === selectedId) ?? null;
  const others = visible.filter((t) => t.id !== selected?.id);
  const step = (by: number) => {
    if (!selected || visible.length < 2) return;
    const i = visible.indexOf(selected);
    setSelectedId(visible[(i + by + visible.length) % visible.length].id);
  };
  const name = principal?.displayName ?? principal?.subject ?? "";

  return (
    <div className="discover">
      <div className="discover__map">
        {error ? null : (
          <TestbedMap testbeds={visible} highlightedId={selected?.id} onSelect={(t) => setSelectedId(t.id)} />
        )}
      </div>

      <header className="discover__head">
        <Chapter path="/catalog" />
        <h1 className="title-xl">Which lab do you need?</h1>
        <TestbedFilters />
        {error && (
          <p role="alert" className="catalog__error">
            {error}
          </p>
        )}
      </header>

      <div className="discover__actions">
        <span className="icon-btn"><Icon name="search" /></span>
        <button
          type="button"
          className="icon-btn"
          aria-pressed={theme === "light"}
          aria-label="Light theme"
          title="Light theme"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        >
          <Icon name="contrast" />
        </button>
        <span className="avatar" title={name}>{initials(name)}</span>
      </div>

      {selected && (
        <div className="discover__card">
          <LabCard testbed={selected} onClose={() => setSelectedId(null)} onPrev={() => step(-1)} onNext={() => step(1)} />
        </div>
      )}

      <div className="discover__bottom">
        <div className="discover__tools">
          <span className="segmented glass">
            <span className="segmented__on">Globe</span>
            <span>Map</span>
            <span>List</span>
          </span>
          <span className="icon-btn glass"><Icon name="plus" /></span>
          <span className="icon-btn glass"><Icon name="minus" /></span>
          <span className="icon-btn glass"><Icon name="pin" /></span>
          <span className="icon-btn glass"><Icon name="layers" /></span>
          <p className="legend glass" aria-live="polite">
            <span className="legend__dot" />
            {visible.length === total ? `${total} testbeds in the federation` : `${visible.length} of ${total} testbeds match`}
          </p>
        </div>
        <TestbedList testbeds={others} highlightedId={selected?.id} onSelect={(t) => setSelectedId(t.id)} />
      </div>

      <div className="discover__request glass">
        <span>Book them as one request</span>
        <button type="button" className="btn btn--primary" onClick={() => navigate("/request")}>
          <Icon name="arrowRight" /> Describe your test
        </button>
      </div>
    </div>
  );
}
