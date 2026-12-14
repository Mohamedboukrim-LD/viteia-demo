import type { BookingRequest, Domain, Testbed } from "../api/client";
import type { IconName } from "../components/icons";
import { PROPOSAL } from "../data/proposal";
import type { Item } from "./bring";

/* The test plan the user builds on "Tell us about your test": front end
   only (the API has no test plans). A template, the assistant, an uploaded
   document or the user fills it in; "Continue to booking" turns it into the
   booking request (POST /bookings). */

export type SectionId = "goal" | "product" | "bring" | "labs" | "steps" | "conditions" | "criteria" | "data" | "when";

export const SECTIONS: { id: SectionId; title: string; icon: IconName; required?: boolean }[] = [
  { id: "goal", title: "Goal", icon: "target", required: true },
  { id: "product", title: "What I'm testing", icon: "package" },
  { id: "bring", title: "What I'm bringing", icon: "upload" },
  { id: "labs", title: "Setup per lab", icon: "buildings" },
  { id: "steps", title: "Test course", icon: "listChecks", required: true },
  { id: "conditions", title: "Conditions to inject", icon: "warning" },
  { id: "criteria", title: "Success criteria", icon: "seal", required: true },
  { id: "data", title: "Data I want back", icon: "database" },
  { id: "when", title: "When and how long", icon: "calendar" },
];

export type Product = { name: string; version: string };

export type LabMode = "real" | "simulated";
export type LabSetup = { labId: string; uses: Domain[]; mode: LabMode };

/** Durations and times are in seconds */
export type PlanStep = { id: string; title: string; seconds: number };

export type ConditionKind = "network-loss" | "latency" | "load" | "sensor" | "light" | "obstacle";
export type Condition = { id: string; kind: ConditionKind; stepId: string; atS: number; forS: number };

export type MetricId = "detection" | "recovery" | "latency" | "fps" | "uptime" | "position" | "dropouts";
export type Operator = "≥" | "≤" | "<" | ">" | "=";
export type Criterion = { id: string; metric: MetricId; op: Operator; value: number };

export type DataItem = "logs" | "video" | "replay" | "metrics" | "raw";
export type ReportFormat = "pdf" | "csv" | "json";

export type Plan = {
  name: string;
  goal: string;
  product: Product;
  /** What the user brings and how each thing gets to its lab */
  bring: Item[];
  /** What the test needs from the labs, whatever lab provides it */
  needs: Domain[];
  labs: LabSetup[];
  steps: PlanStep[];
  conditions: Condition[];
  criteria: Criterion[];
  data: { items: DataItem[]; report: ReportFormat };
  /** Preferred dates (yyyy-mm-dd) and the booking's length in hours */
  when: { from: string; to: string; hours: number };
};

export const emptyPlan = (): Plan => ({
  name: "",
  goal: "",
  product: { name: "", version: "" },
  bring: [],
  needs: [],
  labs: [],
  steps: [],
  conditions: [],
  criteria: [],
  data: { items: [], report: "pdf" },
  when: { from: "", to: "", hours: 2 },
});

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/* What a lab can be used for, by capability. A lab that runs a digital twin
   or a simulator can also offer a simulated robot. */
export const USE_LABEL: Record<Domain, string> = {
  robotics: "Physical robot",
  digital_twin: "Digital twin",
  xr: "VR room and headsets",
  "5g": "5G network slice",
  hpc: "HPC compute",
  iot: "IoT sensors",
  simulation: "Simulator",
};

export const NEED_LABEL: Record<Domain, string> = {
  robotics: "a robot",
  digital_twin: "a digital twin",
  xr: "a VR room",
  "5g": "a 5G network",
  hpc: "HPC compute",
  iot: "IoT sensors",
  simulation: "a simulator",
};

export function usesOf(lab: Testbed, mode: LabMode): Domain[] {
  const canSimulateRobot = lab.domains.includes("simulation") || lab.domains.includes("digital_twin");
  return mode === "simulated" && canSimulateRobot && !lab.domains.includes("robotics")
    ? [...lab.domains, "robotics"]
    : lab.domains;
}

export const labelForUse = (d: Domain, mode: LabMode) =>
  d === "robotics" && mode === "simulated" ? "Simulated robot" : USE_LABEL[d];

export const CONDITIONS: Record<ConditionKind, { label: string; icon: IconName; hint: string }> = {
  "network-loss": { label: "Network loss", icon: "wifiSlash", hint: "The link drops completely" },
  latency: { label: "Latency spike", icon: "timer", hint: "Commands arrive late" },
  load: { label: "High load", icon: "gauge", hint: "The network or compute is busy" },
  sensor: { label: "Sensor failure", icon: "eyeSlash", hint: "A camera or lidar stops" },
  light: { label: "Bad lighting", icon: "sunDim", hint: "The scene goes dark" },
  obstacle: { label: "Obstacle on the route", icon: "barricade", hint: "Something blocks the way" },
};

export const METRICS: Record<MetricId, { label: string; unit: string; op: Operator; value: number }> = {
  detection: { label: "Crack detection rate", unit: "%", op: "≥", value: 95 },
  recovery: { label: "Recovery time", unit: "s", op: "<", value: 10 },
  latency: { label: "Command latency", unit: "ms", op: "≤", value: 20 },
  fps: { label: "VR frame rate", unit: "fps", op: "≥", value: 90 },
  uptime: { label: "Link availability", unit: "%", op: "≥", value: 99.5 },
  position: { label: "Position error", unit: "cm", op: "≤", value: 5 },
  dropouts: { label: "Session drop-outs", unit: "", op: "=", value: 0 },
};

export const OPERATORS: Operator[] = ["≥", "≤", "<", ">", "="];

export const DATA_ITEMS: Record<DataItem, { label: string; icon: IconName }> = {
  logs: { label: "Event logs", icon: "fileText" },
  video: { label: "Video", icon: "camera" },
  replay: { label: "3D replay", icon: "cube" },
  metrics: { label: "Metrics", icon: "chartUp" },
  raw: { label: "Raw sensor data", icon: "database" },
};

export const criterionText = (c: Criterion) => {
  const m = METRICS[c.metric];
  return `${m.label} ${c.op} ${c.value}${m.unit ? (m.unit === "%" ? " %" : ` ${m.unit}`) : ""}`;
};

/** 30 → "30 s", 600 → "10 min", 5400 → "1 h 30 min" */
export function duration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/** 0 → "0:00", 754 → "12:34" */
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export const totalSeconds = (plan: Plan) => plan.steps.reduce((sum, s) => sum + s.seconds, 0);

/* Completeness, for the progress bar and the gate on "Continue to booking" */
export function uncovered(plan: Plan): Domain[] {
  return plan.needs.filter((d) => !plan.labs.some((l) => l.uses.includes(d)));
}

export function sectionDone(plan: Plan, id: SectionId): boolean {
  switch (id) {
    case "goal":
      return plan.goal.trim().length > 0;
    case "product":
      return plan.product.name.trim().length > 0;
    case "bring":
      return plan.bring.length > 0;
    case "labs":
      return plan.labs.some((l) => l.uses.length > 0) && uncovered(plan).length === 0;
    case "steps":
      return plan.steps.length > 0;
    case "conditions":
      return plan.conditions.length > 0;
    case "criteria":
      return plan.criteria.length > 0;
    case "data":
      return plan.data.items.length > 0;
    case "when":
      return plan.when.from !== "" && plan.when.hours > 0;
  }
}

export const readyToBook = (plan: Plan) =>
  sectionDone(plan, "goal") && sectionDone(plan, "steps") && sectionDone(plan, "criteria");

/** What still stops "Continue to booking", in words */
export function missingForBooking(plan: Plan): string[] {
  const out: string[] = [];
  if (!sectionDone(plan, "goal")) out.push("a goal");
  if (!sectionDone(plan, "steps")) out.push("at least one step");
  if (!sectionDone(plan, "criteria")) out.push("a success criterion");
  return out;
}

/* A lab that offers a need, for the mismatch warning: the scripted plan's
   labs first (they have capabilities in the specification), online only,
   not already in the request */
export function labFor(need: Domain, catalogue: Testbed[], exclude: string[]): Testbed | undefined {
  const fits = catalogue.filter((t) => t.status === "online" && t.domains.includes(need) && !exclude.includes(t.id));
  const preferred = ["tb-sofia-robotics", "tb-oulu-5g-xr"];
  return fits.sort((a, b) => Number(preferred.includes(b.id)) - Number(preferred.includes(a.id)))[0];
}

/* Plan → booking request. The two scripted labs have real capability ids;
   others get one derived from the lab and the use (the mock accepts any). */
const KNOWN_CAPABILITY: Record<string, string> = {
  "tb-sofia-robotics:robotics": "cap-quadruped-01",
  "tb-sofia-robotics:digital_twin": "cap-dt-engine",
  "tb-oulu-5g-xr:5g": "cap-5g-slice",
  "tb-oulu-5g-xr:xr": "cap-xr-headset",
};

export const capabilityId = (labId: string, use: Domain) =>
  KNOWN_CAPABILITY[`${labId}:${use}`] ?? `cap-${labId.replace(/^tb-/, "")}-${use}`;

export function toBooking(plan: Plan): BookingRequest {
  const from = plan.when.from || PROPOSAL.window.start.slice(0, 10);
  const start = new Date(`${from}T09:00:00Z`);
  const end = new Date(start.getTime() + Math.max(1, plan.when.hours) * 3_600_000);
  const latency = plan.criteria.find((c) => c.metric === "latency");
  const fps = plan.criteria.find((c) => c.metric === "fps");
  const qos: NonNullable<BookingRequest["qos"]> = {};
  if (latency) qos.maxLatencyMs = latency.value;
  if (fps) qos.minFrameRate = fps.value;
  return {
    purpose: plan.goal.trim() || plan.name.trim() || "Test plan",
    window: { start: start.toISOString().replace(".000", ""), end: end.toISOString().replace(".000", "") },
    resources: plan.labs.flatMap((l) =>
      l.uses.map((u) => ({ testbedId: l.labId, capabilityId: capabilityId(l.labId, u), quantity: u === "xr" ? 2 : 1 })),
    ),
    ...(Object.keys(qos).length ? { qos } : {}),
  };
}
