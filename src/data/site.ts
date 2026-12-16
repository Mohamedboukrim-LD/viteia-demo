import type { TelemetrySample } from "../api/client";

/* Where things stand on the construction site, in the scenario frame (metres;
   x along the road towards the tunnel, z across it), as the 3D view places
   them. */
export const WORKERS = [
  { x: -4, z: 4.5 },
  { x: 2, z: -4.5 },
];
/* The worker who walks into red zone 1 when the testbed raises the alarm */
export const INTRUDER = { z: 2, outsideX: 4.5, insideX: 8.5 };
export const SENSORS = [
  { x: -8, z: 3.8 },
  { x: 0, z: 3.8 },
  { x: 8, z: 3.8 },
  { x: 0, z: -3.8 },
];

/* The average of a metric over the samples received by time t: the live
   figures are judged as the results are, on the average, not on one reading. */
export function averageSoFar(
  samples: TelemetrySample[] | null,
  testbedId: string,
  metric: "latencyMs" | "frameRate",
  t: number,
) {
  const values = (samples ?? [])
    .filter((s) => s.testbedId === testbedId && s.t <= t)
    .map((s) => s.metrics[metric])
    .filter((v): v is number => typeof v === "number");
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : undefined;
}

export type Headsets = { connected: number; booked: number; short: boolean };

/* The XR headsets receiving the stream at the last reading
   (`headsetsConnected`, added up over the labs), against the ones booked;
   undefined before the first reading. Fewer than booked is a shortfall. */
export function headsetsNow(latest: Record<string, TelemetrySample | undefined>, booked: number): Headsets | undefined {
  const counts = Object.values(latest)
    .map((s) => s?.metrics.headsetsConnected)
    .filter((n): n is number => typeof n === "number");
  if (!counts.length) return undefined;
  const connected = counts.reduce((sum, n) => sum + n, 0);
  return { connected, booked, short: connected < booked };
}

/** "2 headsets", or "1 of 2 headsets" when fewer are connected than booked */
export function headsetsText({ connected, booked, short }: Headsets) {
  const n = short ? booked : connected;
  return `${short ? `${connected} of ` : ""}${n} headset${n === 1 ? "" : "s"}`;
}
