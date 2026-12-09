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
