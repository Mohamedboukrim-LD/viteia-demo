import { describe, expect, it } from "vitest";
import type { TelemetrySample } from "../api/client";
import { averageSoFar } from "./site";

const samples: TelemetrySample[] = [
  { t: 0, testbedId: "a", metrics: { latencyMs: 18, robotPosition: { x: -12, y: 0, z: 0 } } },
  { t: 0, testbedId: "b", metrics: { latencyMs: 12, frameRate: 90 } },
  { t: 2, testbedId: "a", metrics: { latencyMs: 22, robotPosition: { x: -10, y: 0, z: 1 } } },
  { t: 2, testbedId: "b", metrics: { latencyMs: 14, frameRate: 87 } },
];

describe("averageSoFar", () => {
  it("averages the samples received by t, for one testbed", () => {
    expect(averageSoFar(samples, "a", "latencyMs", 1)).toBe(18);
    expect(averageSoFar(samples, "a", "latencyMs", 2)).toBe(20);
    expect(averageSoFar(samples, "b", "frameRate", 2)).toBe(88.5);
  });
  it("has no value before data", () => {
    expect(averageSoFar([], "a", "latencyMs", 5)).toBeUndefined();
  });
});
