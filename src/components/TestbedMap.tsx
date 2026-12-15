import { Marker, useMapContext } from "react-simple-maps";
import type { Testbed } from "../api/client";
import { pillLabel } from "../data/look";
import { Globe } from "./Globe";
import "./TestbedMap.css";

type Props = {
  testbeds: Testbed[];
  highlightedId?: string | null;
  onSelect?: (testbed: Testbed) => void;
};

const PILL_H = 28;

/* The federation on the globe: labs are dots with a floating label pill; the
   selected lab is cobalt with a halo. A label sits on the right, unless
   another lab's dot is in its way, or the lab is between 0° and 10° E
   (neighbours to the east): then it sits on the left. */
export function TestbedMap({ testbeds, highlightedId, onSelect }: Props) {
  return (
    <figure className="map" aria-label="Map of Europe with the available testbeds">
      <Globe variant="map" width={1180} height={900} center={[12, 47]} scale={660} fit="meet">
        <Labs testbeds={testbeds} highlightedId={highlightedId} onSelect={onSelect} />
      </Globe>
    </figure>
  );
}

function Labs({ testbeds, highlightedId, onSelect }: Props) {
  const { projection } = useMapContext();
  const at = new Map(testbeds.map((t) => [t.id, projection([t.location.lon, t.location.lat])]));
  return (
    <>
      {testbeds.map((t) => {
        const isHighlighted = t.id === highlightedId;
        const isOnline = t.status === "online";
        const label = pillLabel(t);
        const w = Math.round(label.length * 7.1 + 26);
        const me = at.get(t.id);
        const blocked = testbeds.some((o) => {
          const p = at.get(o.id);
          if (o.id === t.id || !p || !me) return false;
          const dx = p[0] - me[0];
          const dy = p[1] - me[1];
          return dx > 0 && dx < 16 + w + 10 && Math.abs(dy) < PILL_H / 2 + 10;
        });
        const left = blocked || (t.location.lon > 0 && t.location.lon < 10);
        const x = left ? -16 - w : 16;
        return (
          <Marker key={t.id} coordinates={[t.location.lon, t.location.lat]}>
            <g
              role="button"
              tabIndex={0}
              aria-label={`${t.name}, ${t.location.city}, ${isOnline ? "online" : t.status}`}
              className={["map__marker", isOnline ? "" : "map__marker--off", isHighlighted ? "map__marker--active" : ""].join(" ")}
              onClick={() => onSelect?.(t)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect?.(t);
                }
              }}
            >
              {isHighlighted && <circle className="map__halo" r={22} />}
              <circle className="map__dot" r={isHighlighted ? 9 : 7} />
              <g transform={`translate(${x}, -14)`}>
                <rect className="map__pill" width={w} height={PILL_H} rx={14} />
                <text x={13} y={18.5}>
                  {label}
                </text>
              </g>
            </g>
          </Marker>
        );
      })}
    </>
  );
}
