import { describe, expect, it } from "vitest";
import type { TelemetrySample } from "../api/client";
import { averageSoFar, headsetsNow, headsetsText } from "./site";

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

describe("headsetsNow", () => {
  const xr = (testbedId: string, headsetsConnected: unknown): TelemetrySample => ({
    t: 0,
    testbedId,
    metrics: { frameRate: 90, headsetsConnected },
  });

  it("has no value before a lab reports its headsets", () => {
    expect(headsetsNow({}, 2)).toBeUndefined();
    expect(headsetsNow({ a: samples[0], b: samples[1] }, 2)).toBeUndefined();
    expect(headsetsNow({ b: xr("b", "2") }, 2)).toBeUndefined();
  });

  it("adds up the headsets connected over the labs, against the ones booked", () => {
    expect(headsetsNow({ a: samples[0], b: xr("b", 2) }, 2)).toEqual({ connected: 2, booked: 2, short: false });
    expect(headsetsNow({ b: xr("b", 1), c: xr("c", 2) }, 2)).toEqual({ connected: 3, booked: 2, short: false });
  });

  it("is short when fewer are connected than booked", () => {
    expect(headsetsNow({ b: xr("b", 1) }, 2)).toEqual({ connected: 1, booked: 2, short: true });
    expect(headsetsNow({ b: xr("b", 0) }, 2)).toEqual({ connected: 0, booked: 2, short: true });
  });
});

describe("headsetsText", () => {
  it("says how many are connected, and out of how many when short", () => {
    expect(headsetsText({ connected: 2, booked: 2, short: false })).toBe("2 headsets");
    expect(headsetsText({ connected: 1, booked: 1, short: false })).toBe("1 headset");
    expect(headsetsText({ connected: 1, booked: 2, short: true })).toBe("1 of 2 headsets");
    expect(headsetsText({ connected: 0, booked: 1, short: true })).toBe("0 of 1 headset");
  });
});
