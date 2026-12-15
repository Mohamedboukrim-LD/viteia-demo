import { describe, expect, it } from "vitest";
import type { TelemetrySample } from "../api/client";
import { mergeSamples } from "./merge";

const sample = (t: number, testbedId: string, robotSpeedMs?: number): TelemetrySample => ({
  t,
  testbedId,
  metrics: robotSpeedMs === undefined ? { latencyMs: 12 } : { latencyMs: 20, robotSpeedMs },
});

const replayed = [
  sample(26, "robot", 0.8),
  sample(26, "xr"),
  sample(28, "robot", 0.8),
  sample(28, "xr"),
  sample(30, "robot", 0.8),
  sample(30, "xr"),
];

describe("mergeSamples", () => {
  it("replaces the replayed sample with the same time and testbed", () => {
    const stop = { ...sample(30, "robot", 0), events: [{ type: "robot-stopped", severity: "info" as const, message: "stopped" }] };
    const merged = mergeSamples(replayed, [stop], 12);
    expect(merged).toHaveLength(6);
    expect(merged[4]).toBe(stop);
    expect(merged[5]).toBe(replayed[5]);
  });

  it("keeps the replayed samples the reading does not have", () => {
    const merged = mergeSamples(replayed, [sample(30, "robot", 0)], 12);
    expect(merged.slice(0, 4)).toEqual(replayed.slice(0, 4));
  });

  it("leaves samples at or before `since` alone", () => {
    const merged = mergeSamples(replayed, [sample(28, "robot", 0), sample(30, "robot", 0)], 28);
    expect(merged[2]).toBe(replayed[2]);
    expect(merged[4].metrics.robotSpeedMs).toBe(0);
  });

  it("adds new samples in time order", () => {
    const merged = mergeSamples(replayed, [sample(32, "robot", 0), sample(29, "robot", 0.4)], 12);
    expect(merged.map((s) => s.t)).toEqual([26, 26, 28, 28, 29, 30, 30, 32]);
  });
});
