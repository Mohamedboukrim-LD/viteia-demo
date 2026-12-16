import { describe, expect, it } from "vitest";
import type { Domain, Testbed } from "../api/client";
import { draftFrom, followUps, respond, sectionsOf, setupFor, suggestedCriteria } from "./assistant";
import { emptyPlan, missingForBooking, readyToBook, toBooking, uncovered, usesOf, type Plan } from "./model";
import { ROBOT_INSPECTION, TEMPLATES, XR_TRAINING, promptOf } from "./templates";

const lab = (id: string, domains: Domain[]): Testbed =>
  ({ id, name: id, operator: "x", location: { country: "DE", city: "x" }, domains, status: "online", engines: [], qos: {} }) as unknown as Testbed;

const SOFIA = lab("tb-sofia-robotics", ["robotics", "digital_twin", "iot"]);
const OULU = lab("tb-oulu-5g-xr", ["5g", "xr"]);
const STUTTGART = lab("tb-stuttgart-vr", ["xr", "digital_twin"]);
const CATALOGUE = [SOFIA, OULU, STUTTGART];

const planFrom = (labs: Testbed[]): Plan => {
  const built = ROBOT_INSPECTION.build();
  return { ...built, labs: setupFor(labs, built.needs) };
};

describe("the gate on Continue to booking", () => {
  it("needs a goal, a step and a success criterion", () => {
    const plan = emptyPlan();
    expect(readyToBook(plan)).toBe(false);
    expect(missingForBooking(plan)).toEqual(["a goal", "at least one step", "a success criterion"]);
    expect(readyToBook(planFrom([SOFIA, OULU]))).toBe(true);
  });
});

describe("lab setup", () => {
  it("uses each lab for what the test needs and it offers", () => {
    const plan = planFrom([SOFIA, OULU]);
    expect(plan.labs.find((l) => l.labId === SOFIA.id)?.uses).toEqual(["robotics", "digital_twin"]);
    expect(uncovered(plan)).toEqual([]);
  });

  it("finds what no lab in the request can do", () => {
    expect(uncovered(planFrom([STUTTGART]))).toEqual(["robotics", "5g"]);
  });

  it("lets a twin lab offer a simulated robot", () => {
    expect(usesOf(STUTTGART, "real")).not.toContain("robotics");
    expect(usesOf(STUTTGART, "simulated")).toContain("robotics");
  });
});

describe("the assistant", () => {
  it("drafts every section but the success criteria, and says what is missing", () => {
    const reply = draftFrom("check my robot finds cracks when the network drops", { labs: [STUTTGART], catalogue: CATALOGUE }, null);
    expect(sectionsOf(reply.patch)).not.toContain("criteria");
    expect(reply.patch.steps?.length).toBeGreaterThan(0);
    const leads = reply.turns.map((t) => t.lead);
    expect(leads).toContain("You have no success criteria yet.");
    expect(leads).toContain("Your labs can't run all of this yet.");
  });

  it("suggests the lab that fills the gap, and a simulated robot where it can", () => {
    const plan = planFrom([STUTTGART]);
    const chips = followUps(plan, { labs: [STUTTGART], catalogue: CATALOGUE }).flatMap((t) => t.chips ?? []);
    expect(chips.map((c) => c.action)).toEqual(
      expect.arrayContaining([
        { kind: "add-lab", labId: SOFIA.id, use: "robotics" },
        { kind: "simulate", labId: STUTTGART.id },
        { kind: "add-lab", labId: OULU.id, use: "5g" },
      ]),
    );
  });

  it("picks the XR template for a VR training", () => {
    const reply = draftFrom("train 8 people in VR", { labs: [], catalogue: CATALOGUE }, null);
    expect(reply.patch.needs).toEqual(XR_TRAINING.needs);
  });

  it("adds a step with its condition when the light should go dark", () => {
    const plan = planFrom([SOFIA, OULU]);
    const reply = respond(plan, "Add a step where the light goes dark", { labs: [SOFIA, OULU], catalogue: CATALOGUE });
    expect(reply.patch.steps).toHaveLength(plan.steps.length + 1);
    const added = reply.patch.conditions?.at(-1);
    expect(added?.kind).toBe("light");
    expect(reply.patch.steps?.some((s) => s.id === added?.stepId)).toBe(true);
  });

  it("changes a step's duration in the user's words", () => {
    const plan = planFrom([SOFIA, OULU]);
    const reply = respond(plan, "change step 3 to 45 s", { labs: [], catalogue: CATALOGUE });
    expect(reply.patch.steps?.[2].seconds).toBe(45);
  });
});

describe("the booking request made from the plan", () => {
  it("books what each lab is used for, on the first preferred day, with the targets as QoS", () => {
    const booking = toBooking(planFrom([SOFIA, OULU]));
    expect(booking.resources.map((r) => [r.capabilityId, r.quantity])).toEqual([
      ["cap-quadruped-01", 1],
      ["cap-dt-engine", 1],
      ["cap-5g-slice", 1],
      ["cap-xr-headset", 2],
    ]);
    expect(booking.window).toEqual({ start: "2027-02-03T09:00:00Z", end: "2027-02-03T11:00:00Z" });
    expect(booking.qos).toEqual({ maxLatencyMs: 20, minFrameRate: 90 });
  });

  it("carries the plan's own targets, and no VR when no lab is used for it", () => {
    const plan = planFrom([SOFIA]);
    plan.criteria = plan.criteria.map((c) => (c.metric === "latency" ? { ...c, value: 15 } : c)).filter((c) => c.metric !== "fps");
    const booking = toBooking(plan);
    expect(booking.resources.some((r) => r.capabilityId === "cap-xr-headset")).toBe(false);
    expect(booking.qos).toEqual({ maxLatencyMs: 15 });
  });
});

describe("the criteria the assistant suggests", () => {
  it("add the VR frame rate for a robot followed in VR", () => {
    const plan = { ...planFrom([SOFIA, OULU]), criteria: [] };
    expect(suggestedCriteria(plan).map((c) => c.metric)).toEqual(["detection", "recovery", "latency", "fps"]);
  });

  it("stay the robot's own without VR", () => {
    const plan = { ...planFrom([SOFIA, OULU]), needs: ["robotics", "digital_twin", "5g"] as Domain[], criteria: [] };
    expect(suggestedCriteria(plan).map((c) => c.metric)).toEqual(["detection", "recovery", "latency"]);
  });
});

describe("an example written out for the chat", () => {
  it("says what to prove, what happens, what goes wrong and when it passes", () => {
    const text = promptOf(ROBOT_INSPECTION);
    expect(text).toContain("Prove that our robot finds");
    expect(text).toContain("The test: calibrate the robot (10 min)");
    expect(text).toContain("On purpose: network loss for 30 s");
    expect(text).toMatch(/It passes if crack detection rate ≥ 95 %/);
  });

  it("brings the assistant back to the same example", () => {
    for (const t of TEMPLATES) {
      const reply = draftFrom(promptOf(t), { labs: [], catalogue: [] }, null);
      expect(reply.patch.goal).toBe(t.build().goal);
      // The criteria it names are taken, not asked for again
      expect(reply.patch.criteria).toHaveLength(t.build().criteria.length);
      expect(reply.turns.some((x) => x.lead?.startsWith("You have no success"))).toBe(false);
    }
  });
});
