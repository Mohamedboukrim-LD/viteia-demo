import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ExpressionSpecification, LngLatBoundsLike, Map as MapLibre, Marker, PaddingOptions, StyleSpecification } from "maplibre-gl";
import type { Testbed } from "../api/client";
import { photoOf, pillLabel } from "../data/look";
import type { Theme } from "../store/demoStore";
import { getMapCamera, loadEu, saveMapCamera, type Countries } from "./euMapLoad";
import { Icon, type IconName } from "./icons";
import "maplibre-gl/dist/maplibre-gl.css";
import "./EuMap.css";

/* Discover's map: a real, interactive map of the European Union (MapLibre,
   vector tiles from OpenFreeMap, OpenStreetMap data). It opens on the globe
   and flies in to the labs that match. Natural look: land coloured by
   height and ground cover, blue seas and rivers, shaded relief (free
   elevation tiles); outside the EU the land sits under a light veil. Drag
   to pan, scroll to zoom,
   right-drag (or two fingers) to tilt and turn; zoom into a city for 3D
   buildings. MapLibre and the country shapes load only with this scene. */

type Props = {
  /** The labs that match: each gets a pin */
  testbeds: Testbed[];
  highlightedId?: string | null;
  /** Labs already in the request: their pins carry a mark */
  addedIds?: string[];
  onSelect?: (testbed: Testbed) => void;
  theme: Theme;
  /** Space the floating panels take, so the camera frames what is left. */
  padding: PaddingOptions;
  /** WebGL missing or the map failed: the scene shows its flat map instead. */
  onFail?: () => void;
};

/* Mainland EU plus the Canaries, Azores and Cyprus; the camera stays inside */
const EU_BOUNDS: LngLatBoundsLike = [[-34, 25], [46, 72]];
const OVERVIEW_ZOOM_MIN = 2.6;
const TILT = 42;
const TILES = "https://tiles.openfreemap.org/planet";
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
/* Elevation tiles (Mapzen terrain, AWS Open Data; SRTM, GMTED, ETOPO1) */
const DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const DEM_CREDIT = "Terrain: Mapzen, AWS Open Data";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Elevation (metres) for the land colours, low to high */
const RELIEF_STOPS = [0, 400, 1000, 1800, 2800, 4200];

function palette() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    space: v("--geo-space"),
    sea: v("--geo-sea"),
    river: v("--geo-river"),
    relief: RELIEF_STOPS.map((_, i) => v(`--geo-relief-${i}`)),
    wood: v("--geo-wood"),
    grass: v("--geo-grass"),
    farm: v("--geo-farm"),
    wetland: v("--geo-wetland"),
    sand: v("--geo-sand"),
    ice: v("--geo-ice"),
    rock: v("--geo-rock"),
    urban: v("--geo-urban"),
    shade: v("--geo-shade"),
    light: v("--geo-light"),
    accent: v("--geo-accent"),
    veil: v("--geo-veil"),
    euEdge: v("--geo-eu-edge"),
    border: v("--geo-border"),
    road: v("--geo-road"),
    building: v("--geo-building"),
    label: v("--geo-label"),
    halo: v("--geo-label-halo"),
  };
}

function buildStyle({ eu, rest }: Countries): StyleSpecification {
  const c = palette();
  const name: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name"]];
  // Land colour by height: soft greens low, warm uplands, pale rock and snow
  const relief = ["interpolate", ["linear"], ["elevation"], ...RELIEF_STOPS.flatMap((m, i) => [m, c.relief[i]])] as ExpressionSpecification;
  // Vegetation and ground cover (OpenStreetMap, from about zoom 7)
  const cover: ExpressionSpecification = [
    "match",
    ["get", "class"],
    "wood", c.wood,
    "grass", c.grass,
    "farmland", c.farm,
    "wetland", c.wetland,
    "sand", c.sand,
    "ice", c.ice,
    "rock", c.rock,
    c.grass,
  ];
  return {
    version: 8,
    projection: { type: "globe" },
    glyphs: GLYPHS,
    sky: {
      "sky-color": c.space,
      "horizon-color": c.space,
      "fog-color": c.space,
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.6, 4, 0.3, 6, 0],
    },
    // Theme switches are instant (no colour fade on every layer)
    transition: { duration: 0, delay: 0 },
    sources: {
      osm: { type: "vector", url: TILES, attribution: "© OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors" },
      // Elevation, for the shaded relief and the land colour by height. No
      // 3D terrain mesh: MapLibre does not fully support it on the globe
      // (it tears at the horizon), and the shading carries the relief.
      dem: { type: "raster-dem", tiles: [DEM], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: DEM_CREDIT },
      eu: { type: "geojson", data: eu },
      rest: { type: "geojson", data: rest },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.relief[0] } },
      { id: "relief", type: "color-relief", source: "dem", paint: { "color-relief-color": relief, "color-relief-opacity": 1 } },
      {
        id: "landcover",
        type: "fill",
        source: "osm",
        "source-layer": "landcover",
        paint: { "fill-color": cover, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 9, 0.85], "fill-antialias": false },
      },
      {
        id: "parks",
        type: "fill",
        source: "osm",
        "source-layer": "park",
        minzoom: 6,
        paint: { "fill-color": c.wood, "fill-opacity": 0.35, "fill-antialias": false },
      },
      {
        id: "urban",
        type: "fill",
        source: "osm",
        "source-layer": "landuse",
        minzoom: 8,
        filter: ["in", ["get", "class"], ["literal", ["residential", "suburb", "neighbourhood", "quarter", "commercial", "industrial", "retail"]]],
        paint: { "fill-color": c.urban, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0.5, 12, 0.9] },
      },
      {
        id: "hillshade",
        type: "hillshade",
        source: "dem",
        paint: {
          "hillshade-shadow-color": c.shade,
          "hillshade-highlight-color": c.light,
          "hillshade-accent-color": c.accent,
          "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 3, 0.45, 8, 0.3, 13, 0.18],
          "hillshade-illumination-direction": 315,
        },
      },
      // The rest of the world steps back; water draws over it, so the
      // atlas' coarse coasts never show
      { id: "veil", type: "fill", source: "rest", paint: { "fill-color": c.veil, "fill-antialias": false } },
      { id: "water", type: "fill", source: "osm", "source-layer": "water", filter: ["!=", ["get", "brunnel"], "tunnel"], paint: { "fill-color": c.sea } },
      {
        id: "rivers",
        type: "line",
        source: "osm",
        "source-layer": "waterway",
        filter: ["all", ["in", ["get", "class"], ["literal", ["river", "canal"]]], ["!=", ["get", "brunnel"], "tunnel"]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.river,
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 4, 0.5, 8, 1.2, 12, 2.5, 16, 6],
        },
      },
      {
        id: "streams",
        type: "line",
        source: "osm",
        "source-layer": "waterway",
        minzoom: 11,
        filter: ["==", ["get", "class"], "stream"],
        paint: { "line-color": c.river, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.4, 16, 1.6] },
      },
      {
        id: "roads",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 6,
        filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"]]],
        paint: {
          "line-color": c.road,
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 6, 0.4, 12, 1.4, 16, 6],
        },
      },
      {
        id: "buildings",
        type: "fill-extrusion",
        source: "osm",
        "source-layer": "building",
        minzoom: 13,
        paint: {
          "fill-extrusion-color": c.building,
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], 13, 0, 14, 0.9],
        },
      },
      {
        id: "borders",
        type: "line",
        source: "osm",
        "source-layer": "boundary",
        filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
        paint: { "line-color": c.border, "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.5, 8, 1.2] },
      },
      {
        id: "eu-edge",
        type: "line",
        source: "eu",
        maxzoom: 7,
        paint: {
          "line-color": c.euEdge,
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.6, 6, 1.1],
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.9, 7, 0],
        },
      },
      {
        id: "countries",
        type: "symbol",
        source: "osm",
        "source-layer": "place",
        minzoom: 3.2,
        maxzoom: 6,
        filter: ["==", ["get", "class"], "country"],
        layout: {
          "text-field": name,
          "text-font": ["Noto Sans Regular"],
          "text-size": 10.5,
          "text-transform": "uppercase",
          "text-letter-spacing": 0.14,
        },
        paint: { "text-color": c.label, "text-halo-color": c.halo, "text-halo-width": 1.2, "text-opacity": 0.75 },
      },
      {
        id: "cities",
        type: "symbol",
        source: "osm",
        "source-layer": "place",
        minzoom: 5,
        filter: ["in", ["get", "class"], ["literal", ["city", "town"]]],
        layout: {
          "text-field": name,
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 10, 10, 13],
        },
        paint: { "text-color": c.label, "text-halo-color": c.halo, "text-halo-width": 1.2 },
      },
    ],
  };
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    // Released at once: live contexts are capped (16 in Chrome), and the
    // twin's or the map's own would be the ones lost
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

function boundsOf(testbeds: Testbed[]): [[number, number], [number, number]] | null {
  if (!testbeds.length) return null;
  const lons = testbeds.map((t) => t.location.lon);
  const lats = testbeds.map((t) => t.location.lat);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
}

type Pins = Map<string, { marker: Marker; el: HTMLDivElement }>;

/* Labs without a photo yet show the same icon as their card */
const iconOf = (t: Testbed): IconName => (t.domains.includes("hpc") ? "chip" : t.domains.includes("iot") ? "wifi" : "globe");

/* One pin: a mini photo of the lab on a short stem; the name shows on
   hover, on focus and for the chosen lab. */
function Pin({ t, active, added, onSelect }: { t: Testbed; active: boolean; added: boolean; onSelect: () => void }) {
  const photo = photoOf(t.id);
  const classes = ["geo-pin", t.status === "online" ? "" : "geo-pin--off", active ? "geo-pin--active" : "", added ? "geo-pin--added" : ""].join(" ");
  return (
    <button
      type="button"
      className={classes}
      aria-label={`${t.name}, ${t.location.city}, ${t.status}${added ? ", in your request" : ""}`}
      aria-pressed={active}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <span className="geo-pin__thumb">
        {photo ? <img src={photo} alt="" draggable={false} /> : <Icon name={iconOf(t)} size={20} />}
      </span>
      {added && <span className="geo-pin__added" aria-hidden="true"><Icon name="check" size={11} /></span>}
      <span className="geo-pin__name">{pillLabel(t)}</span>
    </button>
  );
}

export function EuMap({ testbeds, highlightedId, addedIds = [], onSelect, theme, padding, onFail }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const euRef = useRef<Countries | null>(null);
  const pinsRef = useRef<Pins>(new Map());
  const [ready, setReady] = useState(false);
  const [slots, setSlots] = useState<{ id: string; el: HTMLDivElement }[]>([]);
  // Until the opening flight lands, other camera moves wait
  const introDone = useRef(false);
  // Latest props for handlers created once
  const latest = useRef({ testbeds, onSelect, padding, highlightedId });
  useLayoutEffect(() => {
    latest.current = { testbeds, onSelect, padding, highlightedId };
  });

  // Map: created once, globe first, then the flight in
  useEffect(() => {
    const pins = pinsRef.current;
    if (!box.current) return;
    if (!webglAvailable()) {
      onFail?.();
      return;
    }
    let cancelled = false;
    let map: MapLibre | null = null;
    let flight: number | undefined;
    Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"), loadEu()])
      .then(([maplibre, worker, eu]) => {
        if (cancelled || !box.current) return;
        // Vite bundles the worker; MapLibre's own path breaks once pre-bundled
        maplibre.setWorkerUrl(worker.default);
        euRef.current = eu;
        // Back from another step: reopen where the map was, no flight
        const resume = getMapCamera();
        map = new maplibre.Map({
          container: box.current,
          style: buildStyle(eu),
          center: [14, 36],
          zoom: 1.35,
          minZoom: 1,
          maxZoom: 17,
          attributionControl: false,
          renderWorldCopies: false,
          fadeDuration: 150,
        });
        mapRef.current = map;
        if (resume) map.jumpTo(resume);
        // The tile licence (OpenStreetMap, ODbL) asks for a visible credit:
        // it stays written out, small, in the corner.
        map.addControl(new maplibre.AttributionControl({ compact: false }), "bottom-right");
        map.on("error", (e) => {
          // Tile or glyph hiccups are not fatal; a broken style is
          if (!map?.isStyleLoaded() && String(e.error?.message ?? "").includes("style")) onFail?.();
        });
        map.once("load", () => {
          if (cancelled || !map) return;
          setReady(true);
          // Where the flight lands: the chosen lab, else the matching labs
          const target = () => {
            if (!map) return null;
            const { testbeds: labs, highlightedId: id, padding: pad } = latest.current;
            const lab = labs.find((t) => t.id === id);
            if (lab) return { center: [lab.location.lon, lab.location.lat] as [number, number], zoom: 4.4, pitch: TILT + 8, bearing: -14, padding: pad };
            const camera = map.cameraForBounds(boundsOf(labs) ?? EU_BOUNDS, { padding: pad, maxZoom: 5 });
            return camera ? { ...camera, pitch: TILT, bearing: -8 } : null;
          };
          // What a flight was aimed at: the chosen lab and the labs shown
          const aim = () => `${latest.current.highlightedId ?? ""}|${latest.current.testbeds.map((t) => t.id).join(",")}`;
          const land = (aimed?: string) => {
            if (cancelled || !map) return;
            introDone.current = true;
            map.setMinZoom(OVERVIEW_ZOOM_MIN);
            map.setMaxBounds(EU_BOUNDS);
            // A filter or a lab chosen during the flight: frame it now, as
            // the effects below did not while the flight was on
            if (aimed !== undefined && aimed !== aim()) {
              const to = target();
              if (to) map.flyTo({ ...to, duration: 1400, essential: true });
            }
          };
          if (resume) {
            land();
          } else if (reducedMotion()) {
            const to = target();
            if (to) map.jumpTo(to);
            land();
          } else {
            // A beat on the globe, then the flight in (about 2.75 s in all)
            flight = window.setTimeout(() => {
              if (cancelled || !map) return;
              const to = target();
              if (!to) return land();
              const aimed = aim();
              map.flyTo({ ...to, duration: 2300, curve: 1.3, essential: true });
              map.once("moveend", () => land(aimed));
            }, 450);
          }
        });
      })
      .catch(() => onFail?.());

    return () => {
      cancelled = true;
      window.clearTimeout(flight);
      // Remember the view for the way back (not mid-flight: then the
      // flight plays again)
      if (map && introDone.current) {
        const c = map.getCenter();
        saveMapCamera({ center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: map.getPadding() });
      }
      pins.forEach(({ marker }) => marker.remove());
      pins.clear();
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Theme: same map, the other palette (read after the theme attribute
  // moves). Only the colours change, so they are set one by one: a style
  // diff would compare the world's country shapes on every switch.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !euRef.current) return;
    const id = requestAnimationFrame(() => {
      const style = buildStyle(euRef.current!);
      if (style.sky) map.setSky(style.sky);
      for (const layer of style.layers) {
        if (!("paint" in layer) || !layer.paint || !map.getLayer(layer.id)) continue;
        for (const [key, value] of Object.entries(layer.paint)) map.setPaintProperty(layer.id, key as Parameters<MapLibre["setPaintProperty"]>[1], value);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [theme, ready]);

  // Pins follow the visible labs: one marker box each, React renders into it
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let alive = true;
    const pins = pinsRef.current;
    import("maplibre-gl").then((maplibre) => {
      if (!alive) return;
      const keep = new Set(testbeds.map((t) => t.id));
      pins.forEach(({ marker }, id) => {
        if (!keep.has(id)) {
          marker.remove();
          pins.delete(id);
        }
      });
      for (const t of testbeds) {
        if (pins.has(t.id)) continue;
        const el = document.createElement("div");
        el.className = "geo-marker";
        const marker = new maplibre.Marker({ element: el, anchor: "bottom", opacityWhenCovered: "0" })
          .setLngLat([t.location.lon, t.location.lat])
          .addTo(map);
        pins.set(t.id, { marker, el });
      }
      setSlots([...pins].map(([id, { el }]) => ({ id, el })));
    });
    return () => {
      alive = false;
    };
  }, [testbeds, ready]);

  // The chosen lab: highlight it, and fly to it when the choice changes
  // (not when the map reopens on a lab already chosen)
  const flownTo = useRef(highlightedId);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    pinsRef.current.forEach(({ el }, id) => {
      el.style.zIndex = id === highlightedId ? "3" : "";
    });
    const changed = flownTo.current !== highlightedId;
    flownTo.current = highlightedId;
    const t = testbeds.find((x) => x.id === highlightedId);
    if (!t || !introDone.current || !changed) return;
    const to = {
      center: [t.location.lon, t.location.lat] as [number, number],
      zoom: Math.max(map.getZoom(), 4.4),
      pitch: TILT + 8,
      bearing: -14,
      padding: latest.current.padding,
    };
    if (reducedMotion()) map.jumpTo(to);
    else map.flyTo({ ...to, duration: 1800, curve: 1.2, essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightedId, ready]);

  // Filters changed with no lab open: frame the labs that match
  const filterKey = testbeds.map((t) => t.id).join(",");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !introDone.current || latest.current.highlightedId) return;
    const b = boundsOf(latest.current.testbeds);
    if (!b) return;
    map.fitBounds(b, { padding: latest.current.padding, maxZoom: 5, pitch: TILT, bearing: -8, duration: reducedMotion() ? 0 : 1400 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  return (
    <>
      <div ref={box} className={`geo${ready ? " geo--ready" : ""}`} aria-label="Map of the European Union with the available testbeds" role="region" />
      {slots.map(({ id, el }) => {
        const t = testbeds.find((x) => x.id === id);
        return t ? createPortal(<Pin t={t} active={t.id === highlightedId} added={addedIds.includes(t.id)} onSelect={() => latest.current.onSelect?.(t)} />, el, id) : null;
      })}
    </>
  );
}
