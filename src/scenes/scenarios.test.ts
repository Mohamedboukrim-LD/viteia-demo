import { describe, expect, it } from "vitest";
import { emptyPlan, type Plan } from "../plan/model";
import { currentIndex, scenariosOf } from "./scenarios";

const plan = (): Plan => ({
  ...emptyPlan(),
  name: "Test",
  steps: [
    { id: "a", title: "Warm up", seconds: 600 },
    { id: "b", title: "Main run", seconds: 1800 },
    { id: "c", title: "Wrap up", seconds: 600 },
  ],
  conditions: [{ id: "x", kind: "network-loss", stepId: "b", atS: 900, forS: 300 }],
});

describe("the plan's steps on the simulation clock", () => {
  it("shares the clock out in proportion to each step's length", () => {
    const s = scenariosOf(plan(), 30);
    expect(s.map((x) => [x.from, x.to])).toEqual([
      [0, 6],
      [6, 24],
      [24, 30],
    ]);
  });

  it("puts a condition at the same point of its step", () => {
    const [cond] = scenariosOf(plan(), 30)[1].conditions;
    expect(cond.label).toBeTruthy();
    expect(cond.from).toBeCloseTo(15);
    expect(cond.to).toBeCloseTo(18);
  });

  it("knows which step is playing, the last one once the clock has run out", () => {
    const s = scenariosOf(plan(), 30);
    expect(currentIndex(s, 0)).toBe(0);
    expect(currentIndex(s, 6)).toBe(1);
    expect(currentIndex(s, 29.9)).toBe(2);
    expect(currentIndex(s, 31)).toBe(2);
  });

  it("plays a default course when there is no plan", () => {
    const s = scenariosOf(null, 30);
    expect(s.length).toBeGreaterThan(1);
    expect(s.at(-1)?.to).toBeCloseTo(30);
  });
});
