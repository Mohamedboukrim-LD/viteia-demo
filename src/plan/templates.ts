import type { Domain } from "../api/client";
import { newItem, type Item, type ItemKind } from "./bring";
import { CONDITIONS, criterionText, duration, newId, type Condition, type Criterion, type Plan, type PlanStep } from "./model";

/* Ready-made scenarios to start from. A template carries everything but
   the labs: the lab setup is made from the labs in the request. */

export type Template = {
  id: string;
  name: string;
  summary: string;
  needs: Domain[];
  /** Saved by the user in this session ("Save as template") */
  own?: boolean;
  build: () => Omit<Plan, "labs">;
};

type StepSpec = [title: string, seconds: number];
type ConditionSpec = [kind: Condition["kind"], stepIndex: number, atS: number, forS: number];
type CriterionSpec = [metric: Criterion["metric"], op?: Criterion["op"], value?: number];

function course(steps: StepSpec[], conditions: ConditionSpec[]): { steps: PlanStep[]; conditions: Condition[] } {
  const made = steps.map(([title, seconds]) => ({ id: newId("step"), title, seconds }));
  return {
    steps: made,
    conditions: conditions.map(([kind, i, atS, forS]) => ({ id: newId("cond"), kind, stepId: made[i].id, atS, forS })),
  };
}

export const criteria = (specs: CriterionSpec[]): Criterion[] =>
  specs.map(([metric, op, value]) => ({
    id: newId("crit"),
    metric,
    op: op ?? (metric === "recovery" ? "<" : metric === "latency" || metric === "position" ? "≤" : metric === "dropouts" ? "=" : "≥"),
    value: value ?? { detection: 95, recovery: 10, latency: 20, fps: 90, uptime: 99.5, position: 5, dropouts: 0 }[metric],
  }));

/* What the user brings: the lab is picked once the labs are known */
const item = (kind: ItemKind, name: string, over: Partial<Item> = {}): Item => newItem(newId("item"), kind, [], { name, ...over });

const WHEN = { from: "2027-02-03", to: "2027-02-10" };

export const ROBOT_INSPECTION: Template = {
  id: "robot-inspection",
  name: "Robot inspection with a digital twin",
  summary: "A robot inspects a site while its digital twin follows it live, in VR too; the network drops on purpose.",
  needs: ["robotics", "digital_twin", "5g", "xr"],
  build: () => ({
    name: "Tunnel crack inspection",
    goal: "Prove that our robot finds at least 95 % of cracks in a tunnel, even when the network drops.",
    product: { name: "Inspection robot", version: "v2.1" },
    bring: [
      item("device", "Inspection robot", { robot: true, delivery: "ship" }),
      item("ai-model", "Crack detection model", { format: "onnx" }),
      item("twin", "Tunnel site model", { format: "glb" }),
      item("software", "Fleet control software", { delivery: "remote" }),
    ],
    needs: ["robotics", "digital_twin", "5g", "xr"],
    ...course(
      [
        ["Calibrate the robot", 600],
        ["Run the inspection route", 1800],
        ["Network drop", 30],
        ["Recovery check", 300],
      ],
      [
        ["network-loss", 2, 0, 30],
        ["light", 1, 720, 120],
      ],
    ),
    criteria: criteria([["detection"], ["recovery"], ["latency"], ["fps"]]),
    data: { items: ["logs", "video", "replay", "metrics"], report: "pdf" },
    when: { ...WHEN, hours: 2 },
  }),
};

export const XR_TRAINING: Template = {
  id: "xr-training",
  name: "Multi-user XR training",
  summary: "Several people train together in VR over 5G; the load peaks halfway.",
  needs: ["xr", "5g"],
  build: () => ({
    name: "Multi-user VR training",
    goal: "Prove that 8 trainees can share one VR session over 5G without motion sickness or drop-outs.",
    product: { name: "VR training app", version: "v1.4" },
    bring: [
      item("xr-app", "VR training app", { format: "unity" }),
      item("data", "Training scenario pack", { format: "json" }),
    ],
    needs: ["xr", "5g"],
    ...course(
      [
        ["Fit and calibrate the headsets", 600],
        ["Guided session", 1500],
        ["Peak load, 8 users", 600],
        ["Debrief survey", 300],
      ],
      [
        ["load", 2, 0, 600],
        ["latency", 1, 900, 60],
      ],
    ),
    criteria: criteria([["fps"], ["latency"], ["dropouts"]]),
    data: { items: ["logs", "video", "metrics"], report: "pdf" },
    when: { ...WHEN, hours: 1 },
  }),
};

export const NETWORK_RESILIENCE: Template = {
  id: "network-resilience",
  name: "5G network resilience",
  summary: "Connected sensors stream over a 5G slice while the link degrades and recovers.",
  needs: ["5g", "iot"],
  build: () => ({
    name: "5G link resilience",
    goal: "Prove that our sensors keep streaming with 99.5 % availability when the 5G link degrades.",
    product: { name: "Sensor gateway", version: "v3.0" },
    bring: [
      item("device", "Gateway unit", { delivery: "ship" }),
      item("data", "Gateway telemetry", { delivery: "remote" }),
    ],
    needs: ["5g", "iot"],
    ...course(
      [
        ["Baseline streaming", 900],
        ["Degraded link", 600],
        ["Full outage", 60],
        ["Recovery", 600],
      ],
      [
        ["latency", 1, 0, 600],
        ["network-loss", 2, 0, 60],
      ],
    ),
    criteria: criteria([["uptime"], ["recovery"]]),
    data: { items: ["logs", "metrics", "raw"], report: "csv" },
    when: { ...WHEN, hours: 2 },
  }),
};

export const COBOT_SAFETY: Template = {
  id: "cobot-safety",
  name: "Cobot safety in a factory cell",
  summary: "A collaborative robot works beside people in a simulated cell; a sensor fails mid-task.",
  needs: ["robotics", "simulation"],
  build: () => ({
    name: "Cobot safety stop",
    goal: "Prove that the cobot stops safely within 0.5 s when a person enters its zone, even if a sensor fails.",
    product: { name: "Cobot controller", version: "v0.9" },
    bring: [
      item("software", "Safety firmware", { format: "container" }),
      item("device", "Cobot arm", { robot: true, delivery: "carry" }),
    ],
    needs: ["robotics", "simulation"],
    ...course(
      [
        ["Set up the cell", 600],
        ["Pick and place", 1200],
        ["Person enters the zone", 120],
        ["Sensor failure", 120],
      ],
      [
        ["obstacle", 2, 0, 120],
        ["sensor", 3, 0, 120],
      ],
    ),
    criteria: criteria([["position", "≤", 2], ["recovery", "<", 1]]),
    data: { items: ["logs", "video", "replay"], report: "pdf" },
    when: { ...WHEN, hours: 2 },
  }),
};

export const TEMPLATES: Template[] = [ROBOT_INSPECTION, XR_TRAINING, NETWORK_RESILIENCE, COBOT_SAFETY];

/** The user's own plan, kept as a template for this session */
export function templateFrom(plan: Plan): Template {
  const { labs: _labs, ...rest } = plan;
  const snapshot = JSON.stringify(rest);
  return {
    id: newId("own"),
    name: plan.name.trim() || "My test plan",
    summary: plan.goal.trim() || "Saved from your plan",
    needs: plan.needs,
    own: true,
    build: () => JSON.parse(snapshot) as Omit<Plan, "labs">,
  };
}

/* The sample document of "Upload a document": what the assistant reads out
   of it (no parser: the content is written here). */
export const SAMPLE_DOCUMENT = "Tunnel_inspection_proposal.pdf";

/** An example written out as a description, as the user would tell the
    assistant: what to prove, what happens, what goes wrong on purpose, when
    it passes. "Edit in chat" puts it in the message box. */
export function promptOf(t: Template): string {
  const plan = t.build();
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const steps = plan.steps.map((s) => `${lower(s.title)} (${duration(s.seconds)})`).join(", then ");
  const problems = plan.conditions
    .map((c) => {
      const step = plan.steps.find((s) => s.id === c.stepId);
      return `${lower(CONDITIONS[c.kind].label)} for ${duration(c.forS)}${step ? ` during "${lower(step.title)}"` : ""}`;
    })
    .join(", and ");
  const passes = plan.criteria.map((c) => lower(criterionText(c))).join(", ");
  return [
    plan.goal,
    steps && `The test: ${steps}.`,
    problems && `On purpose: ${problems}.`,
    passes && `It passes if ${passes}.`,
  ]
    .filter(Boolean)
    .join("\n");
}
