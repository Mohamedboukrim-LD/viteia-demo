import type { Domain, Testbed } from "../api/client";
import { joinWords } from "../data/look";
import {
  CONDITIONS,
  METRICS,
  NEED_LABEL,
  SECTIONS,
  criterionText,
  duration,
  labFor,
  newId,
  sectionDone,
  uncovered,
  usesOf,
  type Condition,
  type ConditionKind,
  type Criterion,
  type LabSetup,
  type Plan,
  type SectionId,
} from "./model";
import { COBOT_SAFETY, NETWORK_RESILIENCE, ROBOT_INSPECTION, XR_TRAINING, criteria, type Template } from "./templates";

/* The assistant of "Tell us about your test", simulated: no LLM. It reads
   the request with a few keyword rules and the plan as it is now (with the
   user's own edits), and answers with sentences written here plus the
   changes it makes to the plan. Every change it makes is marked for review
   in the plan (store). */

export type ChipAction =
  | { kind: "prompt"; text: string }
  | { kind: "criterion"; criterion: Criterion }
  | { kind: "add-lab"; labId: string; use: Domain }
  | { kind: "simulate"; labId: string }
  | { kind: "open-labs" };

export type Chip = { label: string; action: ChipAction };

export type Turn = { lead?: string; text: string; chips?: Chip[] };

export type Reply = { turns: Turn[]; patch: Partial<Plan> };

export type Context = { labs: Testbed[]; catalogue: Testbed[] };

export const EXAMPLE_PROMPTS = [
  "I want to check my robot finds cracks in a tunnel even when the network drops",
  "Train 8 people together in VR over 5G",
  "Keep my sensors streaming when the 5G link degrades",
];

/** The lab setup for the labs in the request: each lab does what the test needs and it offers */
export function setupFor(labs: Testbed[], needs: Domain[], previous: LabSetup[] = []): LabSetup[] {
  return labs.map((lab) => {
    const kept = previous.find((l) => l.labId === lab.id);
    if (kept) return kept;
    return { labId: lab.id, mode: "real", uses: lab.domains.filter((d) => needs.includes(d)) };
  });
}

function pickTemplate(text: string): Template {
  const t = text.toLowerCase();
  // A robot followed in VR is still a robot test
  const robot = /\brobots?\b/.test(t);
  if (!robot && /\b(vr|xr|headset|training|trainee|virtual reality)\b/.test(t)) return XR_TRAINING;
  if (/\b(cobot|factory|arm|pick)\b/.test(t)) return COBOT_SAFETY;
  if (!robot && /\b(sensors?|iot|gateways?|stream(s|ing)?)\b/.test(t)) return NETWORK_RESILIENCE;
  return ROBOT_INSPECTION;
}

/** "the goal, 4 steps and …" for the assistant's sentences */
function filledWords(plan: Plan): string {
  const parts: string[] = [];
  if (plan.goal) parts.push("the goal");
  if (plan.product.name) parts.push("what you're testing");
  if (plan.steps.length) parts.push(`${plan.steps.length} steps`);
  if (plan.conditions.length) parts.push(`${plan.conditions.length} conditions to inject`);
  if (plan.data.items.length) parts.push("the data to bring back");
  if (plan.criteria.length) parts.push(`${plan.criteria.length} success ${plan.criteria.length === 1 ? "criterion" : "criteria"}`);
  if (plan.when.from) parts.push("the dates");
  return joinWords(parts, "and");
}

/* What the assistant adds after any change of its own: a missing success
   criterion and needs no lab covers. */
export function followUps(plan: Plan, ctx: Context): Turn[] {
  const turns: Turn[] = [];
  const gaps = uncovered(plan);
  if (gaps.length) {
    const inRequest = ctx.labs.map((t) => t.id);
    const chips: Chip[] = [];
    for (const need of gaps) {
      const lab = labFor(need, ctx.catalogue, inRequest);
      if (lab && !chips.some((c) => c.action.kind === "add-lab" && c.action.labId === lab.id)) {
        chips.push({ label: `Add ${lab.name}`, action: { kind: "add-lab", labId: lab.id, use: need } });
      }
      if (need === "robotics") {
        const sim = ctx.labs.find((t) => !t.domains.includes("robotics") && usesOf(t, "simulated").includes("robotics"));
        if (sim) chips.push({ label: `Use a simulated robot at ${sim.name}`, action: { kind: "simulate", labId: sim.id } });
      }
    }
    chips.push({ label: "Add or change labs", action: { kind: "open-labs" } });
    const what = joinWords(gaps.map((d) => NEED_LABEL[d]), "and");
    turns.push({
      lead: "Your labs can't run all of this yet.",
      text: ctx.labs.length
        ? `This test needs ${what}, and none of the labs in your request has ${gaps.length > 1 ? "them" : "it"}.`
        : `This test needs ${what}, and there are no labs in your request yet.`,
      chips,
    });
  }
  if (!sectionDone(plan, "criteria")) {
    const fit = suggestedCriteria(plan);
    turns.push({
      lead: "You have no success criteria yet.",
      text: "Without one, nobody can say the test passed. These fit your plan:",
      chips: fit.map((c) => ({ label: criterionText(c), action: { kind: "criterion", criterion: c } })),
    });
  }
  return turns;
}

export function suggestedCriteria(plan: Plan): Criterion[] {
  const has = (m: Criterion["metric"]) => plan.criteria.some((c) => c.metric === m);
  const need = (d: Domain) => plan.needs.includes(d);
  const pool: Criterion["metric"][] =
    need("xr") && !need("robotics")
      ? ["fps", "latency", "dropouts"]
      : need("iot") && !need("robotics")
        ? ["uptime", "recovery", "latency"]
        : ["detection", "recovery", "latency", "position"];
  const picked = pool.filter((m) => !has(m)).slice(0, 3);
  // A robot followed in VR: the frame rate of the VR view too
  if (need("robotics") && need("xr") && !has("fps")) picked.push("fps");
  return criteria(picked.map((m) => [m]));
}

/** The first draft, from the user's own words */
export function draftFrom(text: string, ctx: Context, previous: Plan | null): Reply {
  const built = pickTemplate(text).build();
  // Success criteria come from the user: those the text names (an example
  // edited in the chat says "It passes if …"); otherwise the assistant
  // suggests some, and an empty section is not "drafted"
  const said = built.criteria.filter((c) => text.toLowerCase().includes(METRICS[c.metric].label.toLowerCase()));
  const plan: Plan = { ...built, criteria: said, labs: setupFor(ctx.labs, built.needs, previous?.labs) };
  if (/crack/i.test(text)) plan.goal = "Prove that our robot finds at least 95 % of cracks in a tunnel, even when the network drops.";
  const { criteria: _none, ...rest } = plan;
  const patch: Partial<Plan> = said.length ? plan : rest;
  return {
    patch,
    turns: [
      {
        lead: "Here's a first draft of your plan.",
        text: `From what you said I filled in ${filledWords(plan)}. It's in the plan below: open any part to check it, change it or undo it.`,
      },
      ...followUps(plan, ctx),
    ],
  };
}

/** What the assistant reads out of the uploaded document */
export function draftFromDocument(fileName: string, ctx: Context, previous: Plan | null): Reply {
  const built = ROBOT_INSPECTION.build();
  const plan: Plan = {
    ...built,
    // The proposal names the model as it is: a PyTorch file (the check flags it)
    bring: built.bring.map((i) => (i.kind === "ai-model" ? { ...i, format: "pytorch" as const } : i)),
    name: fileName.replace(/\.(pdf|docx?)$/i, "").replace(/_/g, " "),
    labs: setupFor(ctx.labs, built.needs, previous?.labs),
    criteria: criteria([["detection"], ["recovery", "<", 15]]),
  };
  return {
    patch: plan,
    turns: [
      {
        lead: `I read ${fileName}.`,
        text: `It describes a tunnel inspection with your robot. I filled in ${filledWords(plan)} and two success criteria from section 4 of the document. Please check the plan below: documents don't always say everything.`,
      },
      ...followUps(plan, ctx).filter((t) => !t.lead?.startsWith("You have no success")),
    ],
  };
}

const DURATION = /(\d+(?:[.,]\d+)?)\s*(s|secs?|seconds?|m|mins?|minutes?|h|hours?)\b/i;

function seconds(match: RegExpMatchArray): number {
  const n = Number(match[1].replace(",", "."));
  const unit = match[2].toLowerCase();
  return unit.startsWith("h") ? n * 3600 : unit.startsWith("m") ? n * 60 : n;
}

/** Where a new step about the run goes: after the main run step, else at the end */
function runIndex(plan: Plan): number {
  const i = plan.steps.findIndex((s) => /run|inspect|session|pick|stream/i.test(s.title));
  return i >= 0 ? i : plan.steps.length - 1;
}

function withCondition(plan: Plan, kind: ConditionKind, title: string, len: number): { patch: Partial<Plan>; text: string } {
  const step = { id: newId("step"), title, seconds: len };
  const at = Math.min(plan.steps.length, runIndex(plan) + 1);
  const steps = [...plan.steps.slice(0, at), step, ...plan.steps.slice(at)];
  const condition: Condition = { id: newId("cond"), kind, stepId: step.id, atS: 0, forS: len };
  return {
    patch: { steps, conditions: [...plan.conditions, condition] },
    text: `I added step ${at + 1}, "${title}" (${duration(len)}), and a ${CONDITIONS[kind].label.toLowerCase()} condition on it. It will be a button you can press during the live test.`,
  };
}

/** Answer to a message once there is a plan */
export function respond(plan: Plan, text: string, ctx: Context): Reply {
  const t = text.toLowerCase();
  const time = text.match(DURATION);

  // "change step 3 to 45 s"
  const stepRef = t.match(/step\s*(\d+)/);
  if (stepRef && time && /(change|make|set|to|longer|shorter)/.test(t)) {
    const i = Number(stepRef[1]) - 1;
    const step = plan.steps[i];
    if (step) {
      const steps = plan.steps.map((s, j) => (j === i ? { ...s, seconds: seconds(time) } : s));
      return {
        patch: { steps },
        turns: [{ text: `Step ${i + 1}, "${step.title}", now takes ${duration(seconds(time))}.` }],
      };
    }
  }
  // "remove step 2"
  if (stepRef && /(remove|delete|drop)/.test(t) && !/network/.test(t)) {
    const i = Number(stepRef[1]) - 1;
    const step = plan.steps[i];
    if (step) {
      return {
        patch: { steps: plan.steps.filter((_, j) => j !== i), conditions: plan.conditions.filter((c) => c.stepId !== step.id) },
        turns: [{ text: `I removed step ${i + 1}, "${step.title}", and the conditions tied to it.` }],
      };
    }
  }

  const rules: [RegExp, ConditionKind, string, number][] = [
    [/\b(dark|light|lighting|night|dim)\b/, "light", "Inspection in low light", 300],
    [/\b(network|drops?|signal|outage|connection|disconnect)\b/, "network-loss", "Network drop", 30],
    [/\b(latency|lag|delay)\b/, "latency", "Latency spike", 60],
    [/\b(load|busy|traffic|users)\b/, "load", "High load", 300],
    [/\b(sensor|camera|lidar)\b/, "sensor", "Sensor failure", 120],
    [/\b(obstacle|block|person|worker)\b/, "obstacle", "Obstacle on the route", 120],
  ];
  if (/\b(add|step|inject|test|what if|when|simulate)\b/.test(t)) {
    const rule = rules.find(([re]) => re.test(t));
    if (rule) {
      const [, kind, title, len] = rule;
      const made = withCondition(plan, kind, title, time ? seconds(time) : len);
      return { patch: made.patch, turns: [{ text: made.text }] };
    }
  }

  if (/(criteri|success|target|pass|measure|kpi)/.test(t)) {
    const fit = suggestedCriteria(plan);
    return {
      patch: {},
      turns: [
        fit.length
          ? {
              text: "Pick the ones that fit; each becomes a row you can tune:",
              chips: fit.map((c) => ({ label: criterionText(c), action: { kind: "criterion", criterion: c } })),
            }
          : { text: "Your plan already measures everything I'd suggest. You can still add a row by hand." },
      ],
    };
  }

  // "I also need a VR room", "with a robot"
  const needWords: [RegExp, Domain][] = [
    [/\b(vr|xr|headset)/, "xr"],
    [/\brobot/, "robotics"],
    [/\b(twin)/, "digital_twin"],
    [/\b(hpc|compute|gpu)/, "hpc"],
    [/\b(5g)/, "5g"],
  ];
  const newNeeds = needWords.filter(([re, d]) => re.test(t) && !plan.needs.includes(d)).map(([, d]) => d);
  if (newNeeds.length) {
    const needs = [...plan.needs, ...newNeeds];
    const labs = plan.labs.map((l) => {
      const lab = ctx.labs.find((x) => x.id === l.labId);
      const extra = lab ? usesOf(lab, l.mode).filter((d) => newNeeds.includes(d) && !l.uses.includes(d)) : [];
      return extra.length ? { ...l, uses: [...l.uses, ...extra] } : l;
    });
    const next = { ...plan, needs, labs };
    return {
      patch: { needs, labs },
      turns: [
        { text: `I added ${joinWords(newNeeds.map((d) => NEED_LABEL[d]), "and")} to what this test needs.` },
        ...followUps(next, ctx).filter((x) => !x.lead?.startsWith("You have no success")),
      ],
    };
  }

  if (/(missing|check|ready|review|what else|done)/.test(t)) {
    const open = SECTIONS.filter((s) => !sectionDone(plan, s.id));
    return {
      patch: {},
      turns: open.length
        ? [{ text: `Still open: ${joinWords(open.map((s) => s.title.toLowerCase()), "and")}.` }, ...followUps(plan, ctx)]
        : [{ lead: "Your plan is complete.", text: "Every section is filled in. You can continue to booking." }],
    };
  }

  return {
    patch: {},
    turns: [
      {
        text: "I can add steps, conditions and success criteria, change durations, or check what's missing. For example:",
        chips: [
          { label: "Add a step where the light goes dark", action: { kind: "prompt", text: "Add a step where the light goes dark" } },
          { label: "What should I measure?", action: { kind: "prompt", text: "What success criteria should I use?" } },
          { label: "What's missing?", action: { kind: "prompt", text: "What's missing?" } },
        ],
      },
    ],
  };
}

/** Sections a patch touches, so the plan can mark them for review */
export function sectionsOf(patch: Partial<Plan>): SectionId[] {
  const out = new Set<SectionId>();
  for (const key of Object.keys(patch) as (keyof Plan)[]) {
    if (key === "name") continue;
    out.add(key === "needs" ? "labs" : (key as SectionId));
  }
  return [...out];
}

export const metricUnit = (c: Criterion) => METRICS[c.metric].unit;
