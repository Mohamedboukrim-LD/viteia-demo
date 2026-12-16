import { useEffect } from "react";
import { usePlanContext } from "../../plan/actions";
import { DELIVERY, KINDS, bringSummary, checkItem, shortName } from "../../plan/bring";
import type { Context } from "../../plan/assistant";
import {
  CONDITIONS,
  DATA_ITEMS,
  NEED_LABEL,
  SECTIONS,
  criterionText,
  duration,
  labelForUse,
  sectionDone,
  totalSeconds,
  uncovered,
  type Plan,
  type SectionId,
} from "../../plan/model";
import { usePlanStore } from "../../store/planStore";
import { Icon, type IconName } from "../icons";
import "./PlanCard.css";

/* The test plan's summary, as a card at the end of the conversation (like
   a document Claude writes in a chat), once the questions are answered.
   One row per part, in plain words; a row asks its question again.
   Booking is in the bar above the message box (PlanChat). */

/* What goes in each part, while it is empty */
const PLACEHOLDER: Record<SectionId, string> = {
  goal: "What you want to find out",
  product: "The robot, app or product under test",
  bring: "What you bring, and how it gets to each lab",
  labs: "What each lab does for you",
  steps: "What happens during the test, in order",
  conditions: "Problems caused on purpose, like the network dropping",
  criteria: "How you'll know the test went well",
  data: "Recordings and numbers you get back",
  when: "Dates and how long you need",
};

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/* A part of the plan in one line */
function summaryOf(plan: Plan, id: SectionId, ctx: Context): string | null {
  switch (id) {
    case "goal":
      return plan.goal || null;
    case "product":
      return plan.product.name ? `${plan.product.name}${plan.product.version ? ` ${plan.product.version}` : ""}` : null;
    case "bring":
      return plan.bring.length ? bringSummary(plan.bring) : null;
    case "labs":
      if (plan.labs.length === 0) return null;
      return plan.labs
        .map((l) => {
          const name = ctx.catalogue.find((t) => t.id === l.labId)?.name ?? l.labId;
          const uses = l.uses.map((u) => labelForUse(u, l.mode)).join(", ");
          return uses ? `${name}: ${uses}` : name;
        })
        .join(" · ");
    case "steps":
      if (plan.steps.length === 0) return null;
      return `${plan.steps.length} ${plan.steps.length === 1 ? "step" : "steps"}, ${duration(totalSeconds(plan))}: ${plan.steps.map((s) => s.title).join(", ")}`;
    case "conditions":
      if (plan.conditions.length === 0) return null;
      return plan.conditions
        .map((c) => {
          const n = plan.steps.findIndex((s) => s.id === c.stepId);
          return `${CONDITIONS[c.kind].label}${n >= 0 ? ` in step ${n + 1}` : ""}`;
        })
        .join(", ");
    case "criteria":
      return plan.criteria.length ? plan.criteria.map(criterionText).join(" · ") : null;
    case "data":
      if (plan.data.items.length === 0) return null;
      return `${plan.data.items.map((d) => DATA_ITEMS[d].label).join(", ")} · ${plan.data.report.toUpperCase()} report`;
    case "when":
      if (!plan.when.from) return null;
      return `${day(plan.when.from)}${plan.when.to && plan.when.to !== plan.when.from ? ` to ${day(plan.when.to)}` : ""} · ${plan.when.hours} h`;
  }
}

type Status = "done" | "gap" | "review" | "empty";

function statusOf(plan: Plan, id: SectionId, ctx: Context): Status {
  if (id === "labs" && uncovered(plan).length > 0) return "gap";
  if (id === "bring" && plan.bring.some((i) => !checkItem(i, ctx.labs).ok)) return "gap";
  if (id === "bring" && plan.bring.some((i) => i.drafted)) return "review";
  return sectionDone(plan, id) ? "done" : "empty";
}

const STATUS_ICON: Record<Status, IconName | null> = { done: "check", gap: "warning", review: "sparkle", empty: null };

/* What the user brings, one line each: how it travels, where, and the
   assistant's check */
function BringList({ plan, ctx }: { plan: Plan; ctx: Context }) {
  const drafted = plan.bring.filter((i) => i.drafted).length;
  return (
    <span className="pcard__items">
      {plan.bring.map((i) => {
        const check = checkItem(i, ctx.labs);
        const lab = ctx.labs.find((l) => l.id === i.labId);
        return (
          <span key={i.id} className={`pcard__item${check.ok ? "" : " pcard__item--bad"}`}>
            <Icon name={i.kind === "device" && i.robot ? "robot" : KINDS[i.kind].icon} size={15} />
            <span className="pcard__item-name">{i.name}</span>
            <span className="pcard__item-how">
              {DELIVERY[i.delivery].label}
              {lab && ` · ${shortName(lab)}`}
            </span>
            <Icon name={check.ok ? "check" : "warning"} size={14} />
            {!check.ok && <small>{check.text}</small>}
          </span>
        );
      })}
      {drafted > 0 && (
        <span className="pcard__drafted">
          <Icon name="sparkle" size={13} /> {drafted === plan.bring.length ? "AI-drafted" : `${drafted} AI-drafted`}, please review
        </span>
      )}
    </span>
  );
}

function Row({ id, plan, ctx, disabled }: { id: SectionId; plan: Plan; ctx: Context; disabled: boolean }) {
  const meta = SECTIONS.find((s) => s.id === id)!;
  const reask = usePlanStore((s) => s.reask);
  const status = statusOf(plan, id, ctx);
  const summary = summaryOf(plan, id, ctx);
  const gap = id === "labs" ? uncovered(plan) : [];
  return (
    <li id={`plan-${id}`} className="pcard__row">
      <button
        type="button"
        className="pcard__sum"
        disabled={disabled}
        aria-label={`${meta.title}: ${summary ?? PLACEHOLDER[id]}. Change`}
        onClick={() => reask(id)}
      >
        <span className={`pcard__status pcard__status--${status}`} aria-hidden="true">
          {STATUS_ICON[status] ? <Icon name={STATUS_ICON[status]!} size={12} /> : <Icon name={meta.icon} size={14} />}
        </span>
        <span className="pcard__label">
          {meta.title}
          {meta.required && status === "empty" && <em>Required</em>}
        </span>
        <span className={`pcard__value${summary ? "" : " pcard__value--empty"}${id === "bring" ? " pcard__value--list" : ""}`}>
          {summary ?? PLACEHOLDER[id]}
          {gap.length > 0 && <small>Still missing {gap.map((d) => NEED_LABEL[d]).join(" and ")}</small>}
          {id === "bring" && plan.bring.length > 0 && <BringList plan={plan} ctx={ctx} />}
        </span>
        <span className="pcard__change" aria-hidden="true">
          Change
        </span>
      </button>
    </li>
  );
}

export function PlanCard({ locked = false }: { locked?: boolean }) {
  const plan = usePlanStore((s) => s.plan);
  const source = usePlanStore((s) => s.source);
  const sourceName = usePlanStore((s) => s.sourceName);
  const asking = usePlanStore((s) => s.asking);
  const rename = usePlanStore((s) => s.rename);
  const saveTemplate = usePlanStore((s) => s.saveTemplate);
  const toast = usePlanStore((s) => s.toast);
  const clearToast = usePlanStore((s) => s.clearToast);
  const ctx = usePlanContext();

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(clearToast, 2600);
    return () => window.clearTimeout(id);
  }, [toast, clearToast]);

  if (!plan) return null;
  const done = SECTIONS.filter((s) => sectionDone(plan, s.id)).length;

  return (
    <article className="pcard" aria-label="Your test plan">
      <header className="pcard__head">
        <span className="pcard__icon" aria-hidden="true">
          <Icon name="listChecks" size={20} />
        </span>
        <div className="pcard__title">
          <input
            className="pcard__name"
            aria-label="Plan name"
            placeholder="Untitled test plan"
            value={plan.name}
            disabled={locked}
            onChange={(e) => rename(e.target.value)}
          />
          <span className="pcard__source">
            Test plan ·{" "}
            {source === "template"
              ? `from the example "${sourceName}"`
              : source === "document"
                ? `from ${sourceName}`
                : source === "assistant"
                  ? "drafted with the assistant"
                  : "written by you"}{" "}
            · {done} of {SECTIONS.length} parts
          </span>
        </div>
        <button
          type="button"
          className="pcard__save has-tip"
          aria-label="Save as template"
          data-tip="Save as template"
          disabled={locked}
          onClick={saveTemplate}
        >
          <Icon name="bookmark" size={17} />
        </button>
      </header>

      <ul className="pcard__rows">
        {SECTIONS.map((s) => (
          <Row key={s.id} id={s.id} plan={plan} ctx={ctx} disabled={locked || asking !== null} />
        ))}
      </ul>

      {toast && (
        <p className="pcard__toast" role="status">
          <Icon name="check" size={14} /> {toast}
        </p>
      )}
    </article>
  );
}
