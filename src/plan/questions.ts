import type { Domain } from "../api/client";
import { countryName } from "../data/look";
import {
  ACCEPTS,
  FORMATS,
  KINDS,
  KIND_HINT,
  KIND_ORDER,
  accepted,
  arriveBy,
  checkItem,
  itemsFrom,
  needOf,
  newItem,
  shortDay,
  suggestLab,
  theItem,
  type Delivery,
  type Item,
  type ItemKind,
} from "./bring";
import { respond, suggestedCriteria, type ChipAction, type Context } from "./assistant";
import {
  CONDITIONS,
  DATA_ITEMS,
  METRICS,
  NEED_LABEL,
  criterionText,
  duration,
  labFor,
  newId,
  totalSeconds,
  uncovered,
  usesOf,
  type Condition,
  type ConditionKind,
  type Criterion,
  type DataItem,
  type Plan,
  type PlanStep,
  type SectionId,
} from "./model";
import { TEMPLATES } from "./templates";

/* The plan, one question at a time (like Claude asking before it starts):
   each part of the plan becomes a question with a few answers to pick, the
   draft's own answer first and marked as suggested, and room to type one's
   own. Picking an answer changes the plan; the summary comes at the end. */

/** A part of the plan, or one thing the user brings ("item:<id>") */
export type QuestionId = SectionId | `item:${string}`;

export const itemQuestion = (itemId: string): QuestionId => `item:${itemId}`;
export const itemOfQuestion = (id: QuestionId) => (id.startsWith("item:") ? id.slice(5) : null);

export type Option = {
  id: string;
  label: string;
  detail?: string;
  suggested?: boolean;
  patch: Partial<Plan>;
  /** Something to do besides changing the plan (add a lab, open Discover) */
  effect?: ChipAction;
  /** A change to one thing the user brings, applied to it as it is then */
  item?: { id: string; patch?: Partial<Item>; remove?: boolean };
  /** Why this answer won't work, shown in amber */
  warn?: string;
  /** Written by the assistant, not reviewed yet */
  drafted?: boolean;
};

export type Question = {
  id: QuestionId;
  header: string;
  text: string;
  multi: boolean;
  options: Option[];
  /** Multiple choice: what is ticked when the question opens */
  picked: string[];
  /** Multiple choice: the fewest answers that can be sent */
  min: number;
  /** Placeholder of the box for one's own answer; null: no box */
  other: string | null;
  /** A line from the assistant under the question: its suggestion, or a problem */
  note?: { text: string; tone: "ai" | "warn" };
  /** Small print above the buttons (who can see the user's files) */
  fine?: string;
};

const ORDER: QuestionId[] = ["goal", "product", "bring", "labs", "steps", "conditions", "criteria", "data", "when"];

/** The questions to ask for this plan: the labs only when they fall short */
export function questionsFor(plan: Plan): QuestionId[] {
  return ORDER.filter((id) => id !== "labs" || uncovered(plan).length > 0);
}

const overlaps = (a: Domain[], b: Domain[]) => a.length === 0 || b.length === 0 || a.some((d) => b.includes(d));

/** The examples that fit the plan's needs, built once per question */
function fitting(plan: Plan) {
  return TEMPLATES.filter((t) => overlaps(t.needs, plan.needs)).map((t) => ({ t, built: t.build() }));
}

function longest(steps: PlanStep[]): PlanStep | undefined {
  return [...steps].sort((a, b) => b.seconds - a.seconds)[0];
}

const DEFAULT_FOR: Record<ConditionKind, number> = { "network-loss": 30, latency: 60, load: 300, sensor: 60, light: 120, obstacle: 120 };

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const conditionDetail = (c: Condition, steps: PlanStep[]) => {
  const step = steps.find((s) => s.id === c.stepId);
  return `${duration(c.forS)}${step ? ` during "${step.title}"` : ""}`;
};

const PRIVACY = "Your files stay yours: only you and the lab each one goes to can open it. Encrypted, never shared with other labs, deleted after the test.";

const NEW_LABEL: Record<ItemKind, string> = {
  software: "Software",
  "ai-model": "An AI model",
  twin: "A 3D model or digital twin",
  "xr-app": "An XR app",
  data: "Data",
  device: "Another physical device",
};

/* One thing the user brings: how it gets there and to which lab, as one
   choice. The suggested lab's ways first, then other labs (with the
   assistant's check), a lab to add when none fits, or leaving it out. */
function itemQuestionFor(id: QuestionId, itemId: string, plan: Plan, ctx: Context): Question {
  const item = plan.bring.find((i) => i.id === itemId);
  const base = { id, multi: false, picked: [], min: 1, other: null };
  if (!item) return { ...base, header: "", text: "", options: [] };
  const testDay = plan.when.from || FIRST_DAY;
  const bad = item.format && !accepted(item.format) ? item.format : null;
  const to = bad ? FORMATS[bad].to! : null;
  const ways = KINDS[item.kind].deliveries;
  const way = (d: Delivery, lab: { id: string; name: string }, suggested: boolean): Option => {
    const fixed = d === "upload" && to ? { format: to } : {};
    const probe: Item = { ...item, ...fixed, delivery: d, labId: lab.id };
    const check = checkItem(probe, ctx.labs.some((l) => l.id === lab.id) ? ctx.labs : [...ctx.labs, ...ctx.catalogue.filter((l) => l.id === lab.id)]);
    const label = {
      upload: to ? `Convert it to ${FORMATS[to].label.replace(/ \(.*\)$/, "")} and upload it to ${lab.name}` : `Upload it to ${lab.name}`,
      remote: `Connect it remotely to ${lab.name}`,
      ship: `Ship it to ${lab.name}`,
      carry: `Bring it in person to ${lab.name}`,
    }[d];
    const detail = {
      upload: to
        ? `The labs don't take ${FORMATS[bad!].label}. Upload now or later; it doesn't have to be final`
        : `${item.kind === "device" ? "" : `Accepted: ${ACCEPTS[item.kind]}. `}Upload now or later; it doesn't have to be final`,
      remote: "It stays at your company and connects through an API or a live data stream",
      ship: `It has to arrive by ${shortDay(arriveBy(testDay))}, at the lab's goods reception`,
      carry: `On ${shortDay(testDay)}, check in at reception by 08:30`,
    }[d];
    return {
      id: `${d}-${lab.id}`,
      label,
      detail,
      suggested,
      warn: check.ok ? undefined : check.text,
      patch: {},
      item: { id: item.id, patch: { delivery: d, labId: lab.id, drafted: false, ...fixed } },
    };
  };

  const s = suggestLab(item, ctx.labs);
  const options: Option[] = [];
  if (s) {
    // The way it travels now first (converted, if its format isn't taken)
    const first = ways.includes(item.delivery) ? item.delivery : ways[0];
    for (const d of [first, ...ways.filter((w) => w !== first)]) options.push(way(d, s.lab, options.length === 0));
  } else {
    const lab = labFor(needOf(item), ctx.catalogue, ctx.labs.map((l) => l.id));
    if (lab) {
      const o = way(ways.includes(item.delivery) ? item.delivery : ways[0], lab, true);
      options.push({
        ...o,
        id: `add-${lab.id}`,
        label: `Add ${lab.name} and ${o.label.charAt(0).toLowerCase()}${o.label.slice(1).replace(` to ${lab.name}`, " there")}`,
        detail: `${lab.location.city}, ${countryName(lab.location.country)} · none of your labs can take it`,
        warn: undefined,
        effect: { kind: "add-lab", labId: lab.id, use: needOf(item) },
      });
    }
  }
  for (const lab of ctx.labs) {
    if (options.length >= 3) break;
    if (lab.id === s?.lab.id) continue;
    options.push(way(ways.includes(item.delivery) ? item.delivery : ways[0], lab, false));
  }
  options.push({
    id: "drop",
    label: "Leave it out",
    detail: "I won't bring it after all",
    patch: {},
    item: { id: item.id, remove: true },
  });

  return {
    ...base,
    header: item.kind === "device" && item.robot ? "Robot" : KINDS[item.kind].label,
    text: `How should ${theItem(item)} get there?`,
    options: options.slice(0, 4),
    fine: ways.includes("upload") ? PRIVACY : undefined,
    note: bad
      ? { text: `It's ${FORMATS[bad].label}, which the labs don't accept. Convert it to ${FORMATS[to!].label} first.`, tone: "warn" }
      : s
        ? { text: `${s.lab.name} fits best: ${s.reason}.`, tone: "ai" }
        : { text: `None of your labs can take ${theItem(item)}.`, tone: "warn" },
  };
}

export const FIRST_DAY = "2027-02-03";

export function questionFor(id: QuestionId, plan: Plan, ctx: Context): Question {
  const itemId = itemOfQuestion(id);
  if (itemId) return itemQuestionFor(id, itemId, plan, ctx);
  switch (id as SectionId) {
    case "goal": {
      const options: Option[] = [];
      if (plan.goal) options.push({ id: "draft", label: plan.goal, suggested: true, patch: {} });
      for (const { t, built } of fitting(plan)) {
        if (options.length >= 3) break;
        if (built.goal === plan.goal) continue;
        options.push({
          id: t.id,
          label: built.goal,
          detail: `Like the "${t.name}" example`,
          patch: { goal: built.goal, ...(plan.needs.length ? {} : { needs: built.needs }) },
        });
      }
      return {
        id,
        header: "Goal",
        text: "What should this test prove?",
        multi: false,
        options,
        picked: [],
        min: 1,
        other: "Or say it in your own words",
      };
    }

    case "product": {
      const options: Option[] = [];
      const p = plan.product;
      if (p.name) {
        options.push({
          id: "draft",
          label: `${p.name}${p.version ? ` ${p.version}` : ""}`,
          suggested: true,
          patch: {},
        });
      }
      for (const { t, built } of fitting(plan)) {
        if (options.length >= 2) break;
        if (built.product.name === p.name) continue;
        options.push({
          id: t.id,
          label: `${built.product.name} ${built.product.version}`.trim(),
          detail: `Like the "${t.name}" example`,
          patch: { product: built.product },
        });
      }
      options.push({
        id: "none",
        label: "Nothing of my own",
        detail: "Only what the labs provide",
        patch: { product: { name: "", version: "" } },
      });
      return {
        id,
        header: "What you test",
        text: "What are you testing?",
        multi: false,
        options,
        picked: [],
        min: 1,
        other: "Or name it, e.g. \"Delivery drone v1.2\"",
      };
    }

    // What the user brings: the drafted things ticked, kinds to add; then
    // one question per thing (itemQuestionFor)
    case "bring": {
      const options: Option[] = plan.bring.map((i) => ({
        id: i.id,
        label: i.name,
        detail: `${i.kind === "device" && i.robot ? "Robot" : KINDS[i.kind].label}${i.format && i.delivery === "upload" ? ` · ${FORMATS[i.format].label}` : ""}`,
        drafted: i.drafted,
        patch: {},
      }));
      const add = (id: string, label: string, detail: string) => options.push({ id, label, detail, patch: {} });
      if (!plan.bring.some((i) => i.kind === "device" && i.robot)) add("new-robot", "A robot", "Shipped or brought in person, to a lab with a test track");
      for (const k of KIND_ORDER) {
        if (plan.bring.some((i) => i.kind === k && !(k === "device" && i.robot))) continue;
        add(`new-${k}`, NEW_LABEL[k], KIND_HINT[k]);
      }
      return {
        id,
        header: "What you bring",
        text: "What are you bringing, and how should it get there?",
        multi: true,
        options,
        picked: plan.bring.map((i) => i.id),
        min: 0,
        other: 'Or tell me, e.g. "my drone, and its flight software as a ROS 2 package"',
        fine: PRIVACY,
        note: plan.bring.some((i) => i.drafted)
          ? { text: "I drafted these from your description. Untick what you're not bringing; next, we'll see how each gets to its lab.", tone: "ai" }
          : undefined,
      };
    }

    case "labs": {
      const gaps = uncovered(plan);
      const inRequest = ctx.labs.map((t) => t.id);
      const options: Option[] = [];
      for (const need of gaps) {
        const lab = labFor(need, ctx.catalogue, inRequest);
        if (lab && !options.some((o) => o.id === lab.id)) {
          options.push({
            id: lab.id,
            label: `Add ${lab.name}`,
            detail: `${lab.location.city}, ${countryName(lab.location.country)} · has ${NEED_LABEL[need]}`,
            suggested: options.length === 0,
            patch: {},
            effect: { kind: "add-lab", labId: lab.id, use: need },
          });
        }
        if (need === "robotics") {
          const sim = ctx.labs.find((t) => !t.domains.includes("robotics") && usesOf(t, "simulated").includes("robotics"));
          if (sim) {
            options.push({
              id: `sim-${sim.id}`,
              label: `Use a simulated robot at ${sim.name}`,
              detail: "A good first check; a real robot is needed later",
              patch: {},
              effect: { kind: "simulate", labId: sim.id },
            });
          }
        }
      }
      options.push({
        id: "drop",
        label: "Leave it out",
        detail: `Test without ${gaps.map((d) => NEED_LABEL[d]).join(" and ")}`,
        patch: { needs: plan.needs.filter((d) => !gaps.includes(d)) },
      });
      return {
        id,
        header: "Labs",
        text: `Your labs can't provide ${gaps.map((d) => NEED_LABEL[d]).join(" and ")} yet. What should we do?`,
        multi: false,
        options: options.slice(0, 4),
        picked: [],
        min: 1,
        other: null,
      };
    }

    case "steps": {
      const options: Option[] = [];
      const steps = plan.steps;
      const titles = (s: PlanStep[]) => s.map((x) => x.title).join(" → ");
      const length = (s: PlanStep[]) => duration(s.reduce((n, x) => n + x.seconds, 0));
      if (steps.length) {
        options.push({
          id: "draft",
          label: `${steps.length} steps · ${duration(totalSeconds(plan))}`,
          detail: titles(steps),
          suggested: true,
          patch: {},
        });
        if (steps.length >= 3) {
          const quick = steps.slice(0, Math.ceil(steps.length / 2));
          options.push({
            id: "quick",
            label: `A quick check · ${quick.length} steps · ${length(quick)}`,
            detail: titles(quick),
            patch: { steps: quick, conditions: plan.conditions.filter((c) => quick.some((s) => s.id === c.stepId)) },
          });
        }
        const long = [...steps, { id: newId("step"), title: "Long run", seconds: 1800 }];
        options.push({
          id: "long",
          label: `A longer run · ${long.length} steps · ${length(long)}`,
          detail: "Adds a 30 min endurance run at the end",
          patch: { steps: long },
        });
      } else {
        for (const { t, built } of fitting(plan)) {
          if (options.length >= 3) break;
          options.push({
            id: t.id,
            label: `${built.steps.length} steps · ${length(built.steps)}`,
            detail: `${titles(built.steps)} (from "${t.name}")`,
            suggested: options.length === 0,
            patch: { steps: built.steps, conditions: built.conditions, ...(plan.needs.length ? {} : { needs: built.needs }) },
          });
        }
      }
      return {
        id,
        header: "Test course",
        text: "How should the test run?",
        multi: false,
        options,
        picked: [],
        min: 1,
        other: "Or list the steps, e.g. \"calibrate, then run the route, then return\"",
      };
    }

    case "conditions": {
      const into = longest(plan.steps);
      const options: Option[] = plan.conditions.map((c) => ({
        id: c.id,
        label: CONDITIONS[c.kind].label,
        detail: conditionDetail(c, plan.steps),
        patch: { conditions: [c] },
      }));
      if (into) {
        for (const kind of Object.keys(CONDITIONS) as ConditionKind[]) {
          if (options.length >= 5) break;
          if (plan.conditions.some((c) => c.kind === kind)) continue;
          const c: Condition = { id: `new-${kind}`, kind, stepId: into.id, atS: Math.round(into.seconds / 4), forS: DEFAULT_FOR[kind] };
          options.push({ id: c.id, label: CONDITIONS[kind].label, detail: conditionDetail(c, plan.steps), patch: { conditions: [c] } });
        }
      }
      return {
        id,
        header: "On purpose",
        text: "What should go wrong on purpose, to see how it copes?",
        multi: true,
        options,
        picked: plan.conditions.map((c) => c.id),
        min: 0,
        other: "Or describe a problem, e.g. \"the network drops for 30 s\"",
      };
    }

    case "criteria": {
      const suggested = suggestedCriteria(plan);
      const pool: Criterion[] = [...plan.criteria, ...suggested];
      for (const metric of Object.keys(METRICS) as Criterion["metric"][]) {
        if (pool.length >= 5) break;
        if (pool.some((c) => c.metric === metric)) continue;
        const m = METRICS[metric];
        pool.push({ id: `new-${metric}`, metric, op: m.op, value: m.value });
      }
      return {
        id,
        header: "Pass",
        text: "When does the test pass?",
        multi: true,
        options: pool.map((c) => ({ id: c.id, label: criterionText(c), patch: { criteria: [c] } })),
        picked: plan.criteria.length ? plan.criteria.map((c) => c.id) : suggested.map((c) => c.id),
        min: 1,
        other: "Or write one, e.g. \"latency under 15 ms\"",
      };
    }

    case "data": {
      const items = Object.keys(DATA_ITEMS) as DataItem[];
      return {
        id,
        header: "Data",
        text: "What do you want back after the test?",
        multi: true,
        options: items.map((d) => ({ id: d, label: DATA_ITEMS[d].label, patch: { data: { items: [d], report: plan.data.report } } })),
        picked: plan.data.items.length ? plan.data.items : ["logs", "metrics"],
        min: 0,
        other: null,
      };
    }

    case "when": {
      // The weeks the labs are free, from the first one
      const first = "2027-02-03";
      const hours = plan.when.hours || 2;
      const current = plan.when.from || first;
      const week = (offset: number): Option => {
        const from = shift(first, offset);
        const to = shift(from, 7);
        return {
          id: `w${offset}`,
          label: `${day(from)} to ${day(to)}`,
          detail: offset === 0 ? `The first free week · ${hours} h booking` : `${hours} h booking`,
          suggested: from === current,
          patch: { when: { from, to, hours } },
        };
      };
      return {
        id,
        header: "When",
        text: "When should it run?",
        multi: false,
        options: [week(0), week(7), week(14)],
        picked: [],
        min: 1,
        other: null,
      };
    }
  }
}

/** Several answers ticked: one change to the plan */
export function combine(q: Question, picked: string[], plan: Plan): Partial<Plan> {
  const chosen = q.options.filter((o) => picked.includes(o.id));
  switch (q.id) {
    case "conditions":
      return { conditions: chosen.flatMap((o) => o.patch.conditions ?? []).map((c) => (c.id.startsWith("new-") ? { ...c, id: newId("cond") } : c)) };
    case "criteria":
      return { criteria: chosen.flatMap((o) => o.patch.criteria ?? []).map((c) => (c.id.startsWith("new-") || !plan.criteria.includes(c) ? { ...c, id: newId("crit") } : c)) };
    case "data":
      return { data: { items: chosen.flatMap((o) => o.patch.data?.items ?? []), report: plan.data.report || "pdf" } };
    case "bring": {
      const kept = plan.bring.filter((i) => picked.includes(i.id));
      const added = picked
        .filter((p) => p.startsWith("new-"))
        .map((p) =>
          p === "new-robot"
            ? newItem(newId("item"), "device", [], { name: "Your robot", robot: true })
            : newItem(newId("item"), p.slice(4) as ItemKind, []),
        );
      return { bring: [...kept, ...added] };
    }
    default:
      return chosen[0]?.patch ?? {};
  }
}

/** The answer in the user's words, for the conversation */
export function answerText(q: Question, picked: string[]): string {
  const labels = q.options.filter((o) => picked.includes(o.id)).map((o) => o.label);
  if (labels.length === 0) return q.id === "conditions" ? "Nothing, a clean run" : q.id === "bring" ? "Nothing, the labs provide everything" : "Nothing";
  return q.multi ? labels.join(", ") : labels[0];
}

/** "calibrate, then run the route, then return" → three steps */
export function stepsFrom(text: string): PlanStep[] {
  return text
    .split(/,|;|\n|\bthen\b|\band\b/i)
    .map((s) => s.trim().replace(/^(and|then)\s+/i, ""))
    .filter(Boolean)
    .map((s) => ({ id: newId("step"), title: s[0].toUpperCase() + s.slice(1), seconds: 600 }));
}

/** One's own answer, typed: what it changes in the plan */
export function otherAnswer(id: QuestionId, text: string, plan: Plan, ctx: Context): Partial<Plan> {
  switch (id as SectionId) {
    case "goal":
      return { goal: text };
    case "product": {
      const m = text.match(/^(.*?)\s+(v?\d+(?:\.\d+)*)$/i);
      return { product: { ...plan.product, name: m ? m[1] : text, version: m ? m[2] : "" } };
    }
    case "steps": {
      const steps = stepsFrom(text);
      return steps.length ? { steps, conditions: [] } : {};
    }
    case "bring": {
      if (/^(nothing|none|no(thing)? of my own)\b/i.test(text.trim())) return { bring: [] };
      const heard = itemsFrom(text, () => newId("item"), ctx.labs).filter(
        (i) => !plan.bring.some((b) => b.kind === i.kind && b.name.toLowerCase() === i.name.toLowerCase()),
      );
      return heard.length ? { bring: [...plan.bring, ...heard] } : {};
    }
    default:
      return respond(plan, text, ctx).patch;
  }
}

/** The answer a question gets when it is skipped: the suggested one */
export function defaultAnswer(q: Question, plan: Plan): { patch: Partial<Plan>; option?: Option } {
  if (q.multi) return { patch: combine(q, q.picked, plan) };
  const option = q.options.find((o) => o.suggested);
  if (!option || option.effect) return { patch: {} };
  // One thing the user brings: the suggested way, applied to it
  if (option.item?.patch) {
    const { id, patch } = option.item;
    return { patch: { bring: plan.bring.map((i) => (i.id === id ? { ...i, ...patch } : i)) }, option };
  }
  return { patch: option.patch, option };
}
