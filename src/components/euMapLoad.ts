import type { FeatureCollection, Geometry } from "geojson";
import type { PaddingOptions } from "maplibre-gl";

/* Loading for Discover's 3D map (EuMap), kept apart from the component so
   the projects screen can start it early. */

/* The 27 member states, by ISO 3166-1 numeric code (world-atlas ids) */
const EU = new Set([
  "040", "056", "100", "191", "196", "203", "208", "233", "246", "250", "276", "300", "348", "372",
  "380", "428", "440", "442", "470", "528", "616", "620", "642", "703", "705", "724", "752",
]);

export type Countries = { eu: FeatureCollection<Geometry>; rest: FeatureCollection<Geometry> };

let loading: Promise<Countries> | null = null;

/* The member states' shapes and the rest of the world's (for the veil),
   from the world atlas already in the app */
export function loadEu(): Promise<Countries> {
  loading ??= Promise.all([import("topojson-client"), import("world-atlas/countries-50m.json")]).then(([{ feature }, atlas]): Countries => {
    const topology = (atlas.default ?? atlas) as unknown as Parameters<typeof feature>[0];
    const all = feature(topology, topology.objects.countries) as unknown as FeatureCollection<Geometry>;
    const inEu = (f: (typeof all.features)[number]) => EU.has(String(f.id));
    return {
      eu: { type: "FeatureCollection", features: all.features.filter(inEu) },
      rest: { type: "FeatureCollection", features: all.features.filter((f) => !inEu(f)) },
    };
  }).catch((e: unknown) => {
    loading = null; // a failed load may be tried again
    throw e;
  });
  return loading;
}

/* The projects screen calls this so the map is ready when Discover opens */
export function preloadEuMap(): void {
  void import("maplibre-gl");
  void import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
  void loadEu();
}

/* Where the map's camera was when Discover closed. Coming back from
   another step reopens it there, without the opening flight; entering a
   project (Create or Continue) forgets it, so the flight plays once per
   project. */
export type MapCamera = {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  /** The panels' space at the time: the center is relative to it */
  padding: PaddingOptions;
};

let savedCamera: MapCamera | null = null;

export const getMapCamera = (): MapCamera | null => savedCamera;
export function saveMapCamera(camera: MapCamera): void {
  savedCamera = camera;
}
export function forgetMapCamera(): void {
  savedCamera = null;
}
