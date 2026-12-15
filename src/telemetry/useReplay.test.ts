import { describe, expect, it } from "vitest";
import type { TelemetrySample } from "../api/client";
import { aggregate, stopwatch } from "./useReplay";

const samples: TelemetrySample[] = [
  { t: 0, testbedId: "a", metrics: { latencyMs: 10 } },
  { t: 0, testbedId: "b", metrics: { frameRate: 90 } },
  { t: 2, testbedId: "a", metrics: { latencyMs: 12 }, events: [{ type: "zone-violation", severity: "alarm", message: "in" }] },
  { t: 4, testbedId: "a", metrics: { latencyMs: 11 }, events: [{ type: "zone-cleared", severity: "info", message: "out" }] },
];

describe("aggregate", () => {
  it("keeps the latest sample per testbed up to t", () => {
    const s = aggregate(samples, 2.5);
    expect(s.latest.a?.metrics.latencyMs).toBe(12);
    expect(s.latest.b?.metrics.frameRate).toBe(90);
    expect(s.events).toHaveLength(1);
  });

  it("raises the alarm at the violation and lowers it at the cleared event", () => {
    expect(aggregate(samples, 1).alarm).toBeNull();
    expect(aggregate(samples, 2).alarm?.type).toBe("zone-violation");
    expect(aggregate(samples, 4).alarm).toBeNull();
    expect(aggregate(samples, 4).finished).toBe(true);
  });

  it("handles no batch", () => {
    const s = aggregate(null, 5);
    expect(s.events).toEqual([]);
    expect(s.finished).toBe(false);
  });
});

describe("safety stop", () => {
  const robot = (t: number, robotSpeedMs: number, events?: TelemetrySample["events"]): TelemetrySample => ({
    t,
    testbedId: "robot",
    metrics: { robotSpeedMs },
    events,
  });
  const stopped = [{ type: "robot-stopped", severity: "info" as const, message: "Robot stopped" }];
  const run = [robot(20, 0.8), robot(22, 0, stopped), robot(24, 0), robot(26, 0.8), robot(28, 0.8), robot(30, 0, stopped)];

  it("holds the robot from the stop until it moves again", () => {
    expect(aggregate(run, 21).safetyStop).toBeNull();
    expect(aggregate(run, 22).safetyStop?.t).toBe(22);
    expect(aggregate(run, 25).safetyStop?.t).toBe(22);
    expect(aggregate(run, 26).safetyStop).toBeNull();
  });

  it("is the latest stop, still holding at the end", () => {
    expect(aggregate(run, 30).safetyStop?.t).toBe(30);
    expect(aggregate(run, 40).safetyStop?.t).toBe(30);
  });

  it("is not ended by a testbed that reports no speed", () => {
    const withXr = [...run.slice(0, 2), { t: 22, testbedId: "xr", metrics: { frameRate: 90 } }];
    expect(aggregate(withXr, 23).safetyStop?.t).toBe(22);
  });
});

describe("stopwatch", () => {
  it("keeps the time across stops and goes on from there", () => {
    let now = 0;
    const w = stopwatch(() => now);
    w.start();
    now = 2000;
    expect(w.elapsed()).toBe(2);
    w.stop();
    now = 5000;
    expect(w.elapsed()).toBe(2);
    w.start();
    now = 6500;
    expect(w.elapsed()).toBe(3.5);
  });

  it("does not restart when started twice, and resets to zero", () => {
    let now = 1000;
    const w = stopwatch(() => now);
    w.start();
    now = 2000;
    w.start();
    expect(w.elapsed()).toBe(1);
    w.reset();
    expect(w.elapsed()).toBe(0);
  });
});
