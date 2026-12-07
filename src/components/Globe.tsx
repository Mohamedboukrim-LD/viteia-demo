import type { ReactNode } from "react";
import { ComposableMap, Geographies, Geography, Graticule, Sphere } from "react-simple-maps";
import worldUrl from "world-atlas/countries-110m.json?url";
import "./Globe.css";

/* Europe on a globe you can see the curve of (Figma: "C/Globe — Europe").
   Orthographic projection; the rotation puts the centre over Europe. Colours
   come from the class: globe--map (catalogue), globe--quiet (backgrounds),
   globe--cobalt (the sign-in panel). Markers go in as children. */
type Props = {
  variant: "map" | "quiet" | "cobalt";
  width: number;
  height: number;
  /** [longitude, latitude] at the centre of the view */
  center?: [number, number];
  scale?: number;
  /* "slice" fills the box and crops; "meet" keeps the whole frame in view,
     so the labs stay at the same place on wide screens, with more globe on
     the sides */
  fit?: "slice" | "meet";
  children?: ReactNode;
};

export function Globe({ variant, width, height, center = [14, 50], scale = 1000, fit = "slice", children }: Props) {
  return (
    <ComposableMap
      className={`globe globe--${variant}`}
      projection="geoOrthographic"
      projectionConfig={{ rotate: [-center[0], -center[1], 0], scale }}
      width={width}
      height={height}
      style={{ width: "100%", height: "100%" }}
      preserveAspectRatio={`xMidYMid ${fit}`}
      aria-hidden={children ? undefined : true}
    >
      <Sphere id="globe-sphere" className="globe__sphere" fill="none" stroke="none" strokeWidth={1} />
      <Graticule className="globe__graticule" step={[10, 10]} />
      <Geographies geography={worldUrl}>
        {({ geographies }) =>
          geographies.map((geo) => <Geography key={geo.rsmKey} geography={geo} className="globe__land" tabIndex={-1} />)
        }
      </Geographies>
      {children}
    </ComposableMap>
  );
}
