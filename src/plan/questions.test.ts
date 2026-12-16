import { describe, expect, it } from "vitest";
import type { Domain, Testbed } from "../api/client";
import { setupFor } from "./assistant";
import { emptyPlan, type Plan } from "./model";
import { answerText, combine, defaultAnswer, otherAnswer, questionFor, questionsFor, stepsFrom } from "./questions";
import { ROBOT_INSPECTION } from "./templates";

const lab = (id: string, domains: Domain[]): Testbed =>
  ({ id, name: id, operator: "x", location: { country: "DE", city: "x" }, domains, status: "online", engines: [], qos: {} }) as unknown as Testbed;

const SOFIA = lab("tb-sofia-robotics", ["robotics", "digital_twin", "iot"]);
const OULU = lab("tb-oulu-5g-xr", ["5g", "xr"]);
const STUTTGART = lab("tb-stuttgart-vr", ["xr", "digital_twin"]);
const CATALOGUE = [SOFIA, OULU, STUTTGART];

const planWith = (labs: Testbed[]): Plan => {
  const built = ROBOT_INSPECTION.build();
  return { ...built, labs: setupFor(labs, built.needs) };
};

describe("the plan's questions", () => {
  it("asks about the labs only when they fall short", () => {
    expect(questionsFor(planWith([SOFIA, OULU]))).not.toContain("labs");
    expect(questionsFor(planWith([STUTTGART]))).toContain("labs");
  });

  it("puts the draft's own answer first, as the suggestion", () => {
    const plan = planWith([SOFIA, OULU]);
    const q = questionFor("goal", plan, { labs: [SOFIA, OULU], catalogue: CATALOGUE });
    expect(q.options[0]).toMatchObject({ label: plan.goal, suggested: true });
  });

  it("offers labs that have what is missing", () => {
    const q = questionFor("labs", planWith([STUTTGART]), { labs: [STUTTGART], catalogue: CATALOGUE });
    expect(q.options.some((o) => o.effect?.kind === "add-lab" && o.effect.labId === SOFIA.id)).toBe(true);
    expect(q.options.at(-1)?.id).toBe("drop");
  });

  it("ticks the suggested criteria when the plan has none", () => {
    const plan = { ...planWith([SOFIA, OULU]), criteria: [] };
    const q = questionFor("criteria", plan, { labs: [SOFIA, OULU], catalogue: CATALOGUE });
    expect(q.picked.length).toBeGreaterThan(0);
    const patch = combine(q, q.picked, plan);
    expect(patch.criteria?.length).toBe(q.picked.length);
  });

  it("turns ticked problems into conditions, and none into a clean run", () => {
    const plan = planWith([SOFIA, OULU]);
    const q = questionFor("conditions", plan, { labs: [SOFIA, OULU], catalogue: CATALOGUE });
    expect(combine(q, q.picked, plan).conditions).toHaveLength(plan.conditions.length);
    expect(combine(q, [], plan).conditions).toEqual([]);
    expect(answerText(q, [])).toBe("Nothing, a clean run");
  });

  it("drops the conditions of steps a quick check leaves out", () => {
    const plan = planWith([SOFIA, OULU]);
    const q = questionFor("steps", plan, { labs: [SOFIA, OULU], catalogue: CATALOGUE });
    const quick = q.options.find((o) => o.id === "quick")!;
    const kept = quick.patch.steps!.map((s) => s.id);
    expect(quick.patch.conditions!.every((c) => kept.includes(c.stepId))).toBe(true);
  });

  it("starts an empty plan from the examples", () => {
    const q = questionFor("steps", emptyPlan(), { labs: [], catalogue: CATALOGUE });
    expect(q.options.length).toBeGreaterThan(0);
    expect(q.options[0].patch.steps?.length).toBeGreaterThan(0);
  });

  it("reads one's own answers", () => {
    expect(stepsFrom("calibrate, then run the route, then return").map((s) => s.title)).toEqual(["Calibrate", "Run the route", "Return"]);
    const plan = planWith([SOFIA, OULU]);
    expect(otherAnswer("product", "Delivery drone v1.2", plan, { labs: [], catalogue: [] }).product).toMatchObject({ name: "Delivery drone", version: "v1.2" });
  });

  it("takes the suggestion when a question is skipped", () => {
    const plan = { ...planWith([SOFIA, OULU]), when: { from: "", to: "", hours: 2 } };
    const q = questionFor("when", plan, { labs: [], catalogue: [] });
    expect(defaultAnswer(q, plan).patch.when?.from).toBe("2027-02-03");
  });
});
