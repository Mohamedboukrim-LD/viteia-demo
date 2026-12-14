import { CONDITIONS, type Plan } from "../plan/model";
import type { IconName } from "../components/icons";

/* The test plan's steps, played one after the other on the simulation's
   clock. The replay lasts `total` seconds (30 in the demo); each step gets
   its share of it, in proportion to its length in the plan, so a 12 min
   step and a 3 min one keep their weight. A condition caused on purpose
   lands at the same point of its step. */

export type ScenarioCondition = { label: string; icon: IconName; from: number; to: number };

export type Scenario = {
  id: string;
  title: string;
  /** Length in the plan (real time, seconds) */
  seconds: number;
  /** Where it plays on the simulation clock (seconds) */
  from: number;
  to: number;
  conditions: ScenarioCondition[];
};

/** When the user came here without a plan (a typed URL, an old session) */
const FALLBACK: { title: string; seconds: number }[] = [
  { title: "Start and calibrate", seconds: 300 },
  { title: "Run the inspection route", seconds: 1200 },
  { title: "Network drop", seconds: 300 },
  { title: "Return to base", seconds: 300 },
];

export function scenariosOf(plan: Plan | null, total: number): Scenario[] {
  const steps = plan?.steps.length
    ? plan.steps
    : FALLBACK.map((s, i) => ({ id: `fallback-${i}`, title: s.title, seconds: s.seconds }));
  const sum = steps.reduce((n, s) => n + Math.max(1, s.seconds), 0);
  let at = 0;
  return steps.map((s) => {
    const from = at;
    const span = (Math.max(1, s.seconds) / sum) * total;
    at += span;
    const scale = span / Math.max(1, s.seconds);
    return {
      id: s.id,
      title: s.title || "Untitled step",
      seconds: s.seconds,
      from,
      to: at,
      conditions: (plan?.conditions ?? [])
        .filter((c) => c.stepId === s.id)
        .map((c) => ({
          label: CONDITIONS[c.kind].label,
          icon: CONDITIONS[c.kind].icon,
          from: from + Math.min(c.atS, s.seconds) * scale,
          to: Math.min(at, from + (Math.min(c.atS, s.seconds) + Math.max(1, c.forS)) * scale),
        })),
    };
  });
}

/** The scenario playing at `t`: the last one once the clock has run out */
export function currentIndex(scenarios: Scenario[], t: number): number {
  const i = scenarios.findIndex((s) => t < s.to);
  return i === -1 ? scenarios.length - 1 : i;
}
