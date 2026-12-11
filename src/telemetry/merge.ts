import type { TelemetrySample } from "../api/client";

/* The samples read after an injected event (`GET /telemetry?since=`) in
   the batch being replayed. A sample read later replaces the replayed one
   with the same `t` and testbed; the others are kept. Samples at or before
   `since` were already received and are not touched: the mock ignores
   `since` and answers with its whole example. Sorted by `t`, testbeds in
   the order of the batch. */
export function mergeSamples(replayed: TelemetrySample[], read: TelemetrySample[], since: number): TelemetrySample[] {
  const key = (s: TelemetrySample) => `${s.t}|${s.testbedId}`;
  const later = new Map(read.filter((s) => s.t > since).map((s) => [key(s), s]));
  const merged = replayed.map((s) => {
    const newer = later.get(key(s));
    if (!newer) return s;
    later.delete(key(s));
    return newer;
  });
  // Samples the replayed batch did not have, at their place in time
  return [...merged, ...later.values()].sort((a, b) => a.t - b.t);
}
