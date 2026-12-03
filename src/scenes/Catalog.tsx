import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "../api/client";
import { TestbedFilters } from "../components/TestbedFilters";
import { TestbedList } from "../components/TestbedList";
import { TestbedMap } from "../components/TestbedMap";
import { filterTestbeds, useDemoStore } from "../store/demoStore";
import "./Catalog.css";

export function Catalog() {
  const loadTestbeds = useDemoStore((s) => s.loadTestbeds);
  const testbeds = useDemoStore((s) => s.testbeds);
  const activeDomains = useDemoStore((s) => s.activeDomains);
  const visible = useMemo(() => filterTestbeds(testbeds, activeDomains), [testbeds, activeDomains]);
  const total = testbeds.length;
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // GET /testbeds, logged so scene 2's API panel shows it before the booking.
  // Runs again after a reset (R), which empties the catalogue.
  const loaded = total > 0;
  useEffect(() => {
    if (loaded) return;
    loadTestbeds().catch((e: unknown) => setError(errorMessage(e)));
  }, [loaded, loadTestbeds]);

  return (
    <div className="catalog">
      <TestbedFilters />
      <div className="catalog__map">
        {error ? (
          <p role="alert" className="catalog__error">{error}</p>
        ) : (
          <TestbedMap
            testbeds={visible}
            highlightedId={highlightedId}
            onSelect={(t) => setHighlightedId(t.id)}
          />
        )}
      </div>
      <TestbedList
        testbeds={visible}
        total={total}
        highlightedId={highlightedId}
        onSelect={(t) => setHighlightedId(t.id)}
      />
    </div>
  );
}
