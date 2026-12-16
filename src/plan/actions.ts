import { useMemo } from "react";
import type { Testbed } from "../api/client";
import { useDemoStore } from "../store/demoStore";
import { usePlanStore } from "../store/planStore";
import { followUps, setupFor, type ChipAction, type Context } from "./assistant";
import { checkItem, sampleFile } from "./bring";
import { NEED_LABEL, criterionText, toBooking, type Plan } from "./model";
import { answerText, combine, defaultAnswer, questionFor, type Option, type Question } from "./questions";

/* What the planner does across the two stores: the labs of the request live
   in the demo store, the plan in the plan store. Used by the scene and by
   the director (space bar). */

export function planContext(): Context {
  const { requestLabIds, testbeds } = useDemoStore.getState();
  return {
    labs: requestLabIds.map((id) => testbeds.find((t) => t.id === id)).filter((t): t is Testbed => t !== undefined),
    catalogue: testbeds,
  };
}

/** The same, kept up to date in a component */
export function usePlanContext(): Context {
  const ids = useDemoStore((s) => s.requestLabIds);
  const catalogue = useDemoStore((s) => s.testbeds);
  return useMemo(
    () => ({ labs: ids.map((id) => catalogue.find((t) => t.id === id)).filter((t): t is Testbed => t !== undefined), catalogue }),
    [ids, catalogue],
  );
}

const onlyLabs = (turns: ReturnType<typeof followUps>) => turns.filter((t) => !t.lead?.startsWith("You have no success"));

/** Adds a lab to the request, set up for what the plan needs */
export function addLab(labId: string) {
  const demo = useDemoStore.getState();
  const planner = usePlanStore.getState();
  const lab = demo.testbeds.find((t) => t.id === labId);
  const plan = planner.plan;
  if (!lab) return;
  if (!demo.requestLabIds.includes(labId)) demo.toggleRequestLab(labId);
  // No plan yet (the assistant still writing): the draft sets the lab up
  if (!plan) return;
  const ctx = planContext();
  const labs = setupFor(ctx.labs, plan.needs, plan.labs);
  const gives = lab.domains.filter((d) => plan.needs.includes(d));
  planner.assist({ labs }, [
    {
      text: gives.length
        ? `I added ${lab.name} to your request. It gives you ${gives.map((d) => NEED_LABEL[d]).join(" and ")}.`
        : `I added ${lab.name} to your request.`,
    },
    ...onlyLabs(followUps({ ...plan, labs }, ctx)),
  ]);
}

/** Runs a lab in simulation: a twin or simulator lab then offers a simulated robot */
export function simulateAt(labId: string) {
  const planner = usePlanStore.getState();
  const plan = planner.plan;
  if (!plan) return;
  const lab = planContext().labs.find((t) => t.id === labId);
  const labs = plan.labs.map((l) =>
    l.labId === labId ? { ...l, mode: "simulated" as const, uses: [...new Set([...l.uses, "robotics" as const])] } : l,
  );
  planner.assist({ labs }, [
    {
      text: `${lab?.name ?? "The lab"} now runs a simulated robot in its digital twin. That's a good first check; a physical robot is still needed before certification.`,
    },
    ...onlyLabs(followUps({ ...plan, labs }, planContext())),
  ]);
}

export function runChip(action: ChipAction, navigate: (to: string) => void) {
  const planner = usePlanStore.getState();
  switch (action.kind) {
    case "prompt":
      planner.ask(action.text, planContext());
      return;
    case "criterion": {
      const plan = planner.plan;
      if (!plan || plan.criteria.some((c) => c.metric === action.criterion.metric)) return;
      planner.assist({ criteria: [...plan.criteria, action.criterion] }, [
        { text: `Added: ${criterionText(action.criterion)}. You can tune the value in the plan.` },
      ]);
      return;
    }
    case "add-lab":
      addLab(action.labId);
      return;
    case "simulate":
      simulateAt(action.labId);
      return;
    case "open-labs":
      navigate("/catalog");
  }
}

/* Answers to the plan's questions. An answer can also do something: add a
   lab to the request (the plan's lab setup follows the request) or run a
   lab's robot in simulation. */
function applyEffect(effect: ChipAction, navigate: (to: string) => void) {
  const demo = useDemoStore.getState();
  const planner = usePlanStore.getState();
  switch (effect.kind) {
    case "add-lab":
      if (!demo.requestLabIds.includes(effect.labId)) demo.toggleRequestLab(effect.labId);
      if (planner.plan) {
        const ctx = planContext();
        const labs = ctx.labs.some((t) => t.id === effect.labId)
          ? ctx.labs
          : [...ctx.labs, ...ctx.catalogue.filter((t) => t.id === effect.labId)];
        usePlanStore.setState({ plan: { ...planner.plan, labs: setupFor(labs, planner.plan.needs, planner.plan.labs) } });
      }
      return;
    case "simulate": {
      const plan = planner.plan;
      if (!plan) return;
      const labs = plan.labs.map((l) =>
        l.labId === effect.labId ? { ...l, mode: "simulated" as const, uses: [...new Set([...l.uses, "robotics" as const])] } : l,
      );
      usePlanStore.setState({ plan: { ...plan, labs } });
      return;
    }
    case "open-labs":
      navigate("/catalog");
      return;
    case "prompt":
    case "criterion":
      return;
  }
}

/** One answer picked */
export function pickAnswer(option: Option, navigate: (to: string) => void) {
  if (option.effect) applyEffect(option.effect, navigate);
  if (option.effect?.kind === "open-labs") return;
  // One thing the user brings: changed as it is now (an upload may be running)
  const planner = usePlanStore.getState();
  if (option.item?.remove) planner.removeItem(option.item.id);
  else if (option.item?.patch) planner.editItem(option.item.id, option.item.patch);
  usePlanStore.getState().answer(option.patch, option.label);
}

/** Several answers ticked */
export function pickAnswers(q: Question, picked: string[], plan: Plan) {
  usePlanStore.getState().answer(combine(q, picked, plan), answerText(q, picked));
}

/** "Continue to booking": the plan becomes the booking request */
export function continueToBooking() {
  const plan = usePlanStore.getState().plan;
  if (!plan) return;
  const demo = useDemoStore.getState();
  demo.setProposal(toBooking(plan));
  demo.setRequestPhase("proposed");
}

/* Director steps (the recording) */
export const DEMO_REQUEST = "I want to check my robot finds cracks in a tunnel even when the network drops";

export function directorDescribe() {
  usePlanStore.getState().enter();
  usePlanStore.getState().setAutoType(DEMO_REQUEST);
}

/* Answers every question with the suggested answer, one after the other,
   at a pace the recording can follow */
export function directorAnswerAll() {
  const next = () => {
    const { plan, asking } = usePlanStore.getState();
    if (!plan) return;
    if (!asking) {
      // Between two questions: wait for the next one, or stop at the summary
      if (usePlanStore.getState().queue.length || usePlanStore.getState().busy !== null) window.setTimeout(next, 300);
      return;
    }
    const q = questionFor(asking, plan, planContext());
    if (q.multi) pickAnswers(q, q.picked, plan);
    else {
      const option = q.options.find((o) => o.suggested) ?? q.options[0];
      if (option) pickAnswer(option, () => undefined);
      else usePlanStore.getState().answer(defaultAnswer(q, plan).patch, "Keep it as it is");
    }
    window.setTimeout(next, 900);
  };
  next();
}

/* Gets everything the user brings ready for test day, one after the other:
   fixes what the assistant flagged, uploads, tests the connections (they
   pass), ships the devices (they arrive) */
export function directorReadyAll() {
  const planner = usePlanStore.getState();
  const items = planner.plan?.bring ?? [];
  const labs = planContext().labs;
  items.forEach((item, n) => {
    window.setTimeout(() => {
      const store = usePlanStore.getState();
      const check = checkItem(item, labs);
      if ("fix" in check && check.fix) store.editItem(item.id, check.fix.patch);
      const now = usePlanStore.getState().plan?.bring.find((i) => i.id === item.id);
      if (!now) return;
      if (now.delivery === "upload" && !now.file) store.uploadItem(now.id, sampleFile(now));
      if (now.delivery === "remote" && now.link?.state !== "ok") store.testLink(now.id, true);
      if (now.delivery === "ship" && now.parcel?.state !== "arrived") store.shipItem(now.id);
      if (now.delivery === "carry" && now.parcel?.state !== "arrived") store.checkInItem(now.id);
    }, n * 500);
  });
}
