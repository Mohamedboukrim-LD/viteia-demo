import { useEffect, useRef } from "react";
import { DOMAIN_ICON, DOMAIN_SHORT, countryName, photoOf } from "../../data/look";
import { continueToBooking, usePlanContext } from "../../plan/actions";
import type { Context } from "../../plan/assistant";
import { CONDITIONS, NEED_LABEL, criterionText, duration } from "../../plan/model";
import { SAMPLE_DOCUMENT, TEMPLATES, promptOf, type Template } from "../../plan/templates";
import { useDemoStore } from "../../store/demoStore";
import { usePlanStore } from "../../store/planStore";
import { BrandMark } from "../BrandMark";
import { Icon, type IconName } from "../icons";
import { Crumbs } from "./Crumbs";
import "./PlanStart.css";

/* The first step of "Tell us about your test": laid out like
   Discover, with the labs picked so far and four plain ways to describe
   the test, one sentence each. The workspace (assistant + plan) opens once
   a way is picked; "Start from an example" lists the examples as cards of
   text, under a breadcrumb back to the ways; one opens to read in full,
   then to use as it is or to edit in the chat. */

type Way = {
  id: "assistant" | "template" | "document" | "blank";
  icon: IconName;
  title: string;
  text: string;
};

const WAYS: Way[] = [
  { id: "assistant", icon: "sparkle", title: "Tell the assistant", text: "Describe it in your own words. It writes the plan for you." },
  { id: "template", icon: "cards", title: "Start from an example", text: "Pick a common test and adjust it to yours." },
  { id: "document", icon: "upload", title: "Upload a document", text: "We read your proposal or spec and fill in the plan." },
  { id: "blank", icon: "notePencil", title: "Fill it in myself", text: "Answer a few questions, one at a time." },
];

function Labs({ ctx, onOpenLabs, readOnly = false }: { ctx: Context; onOpenLabs: () => void; readOnly?: boolean }) {
  const toggleRequestLab = useDemoStore((s) => s.toggleRequestLab);
  // Book needs a lab: the last one stays (change it in Discover). Booked:
  // the labs are the booking's, shown only.
  const removable = !readOnly && ctx.labs.length > 1;
  return (
    <div className="slabs" role="group" aria-label="Labs in your request">
      {ctx.labs.length ? (
        ctx.labs.map((t) => {
          const photo = photoOf(t.id);
          return (
            <span key={t.id} className={`slab${removable ? " slab--removable" : ""}`}>
              <span className="slab__photo">{photo ? <img src={photo} alt="" /> : <Icon name="buildings" size={16} />}</span>
              <span className="slab__text">
                <strong>{t.name}</strong>
                <small>
                  {t.location.city}, {countryName(t.location.country)}
                </small>
              </span>
              {removable && (
                <button
                  type="button"
                  className="slab__remove"
                  aria-label={`Remove ${t.name}`}
                  title="Remove"
                  onClick={() => toggleRequestLab(t.id)}
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </span>
          );
        })
      ) : (
        <span className="slab">
          <span className="slab__photo">
            <Icon name="buildings" size={16} />
          </span>
          <span className="slab__text">
            <strong>Labs</strong>
            <small>None yet: the assistant can suggest some</small>
          </span>
        </span>
      )}
      {!readOnly && (
        <button type="button" className="slab slab--change" onClick={onOpenLabs}>
          <span className="slab__photo">
            <Icon name="plus" size={15} />
          </span>
          {ctx.labs.length ? "Add labs" : "Choose labs"}
        </button>
      )}
    </div>
  );
}

/* One example, as a card of text: what it proves, what happens, what goes
   wrong on purpose, when it passes. A click opens it to read in full. */
function ExampleCard({ t, ctx, onOpen }: { t: Template; ctx: Context; onOpen: () => void }) {
  const built = t.build();
  const total = built.steps.reduce((sum, s) => sum + s.seconds, 0);
  const missing = t.needs.filter((d) => !ctx.labs.some((l) => l.domains.includes(d)));
  return (
    <li className="sex">
      <button type="button" className="sex__card" onClick={onOpen} aria-haspopup="dialog">
        <span className="sex__needs">
          {t.needs.map((d) => (
            <span key={d} className="sex__need">
              <Icon name={DOMAIN_ICON[d]} size={13} /> {DOMAIN_SHORT[d]}
            </span>
          ))}
        </span>
        <strong className="sex__name">{t.name}</strong>
        <span className="sex__goal">{built.goal || t.summary}</span>
        <span className="sex__facts">
          <span>
            <Icon name="listChecks" size={14} /> {built.steps.length} steps · {duration(total)}
          </span>
          {built.conditions.length > 0 && (
            <span>
              <Icon name="warning" size={14} />{" "}
              {[...new Set(built.conditions.map((c) => CONDITIONS[c.kind].label))].join(", ")}
            </span>
          )}
          {built.criteria.length > 0 && (
            <span>
              <Icon name="seal" size={14} /> {criterionText(built.criteria[0])}
              {built.criteria.length > 1 && ` +${built.criteria.length - 1}`}
            </span>
          )}
        </span>
        <span className="sex__foot">
          {ctx.labs.length > 0 ? (
            <span className={`sex__fit${missing.length ? " sex__fit--gap" : ""}`}>
              <Icon name={missing.length ? "info" : "check"} size={13} />
              {missing.length ? `Also needs ${missing.map((d) => NEED_LABEL[d]).join(" and ")}` : "Fits your labs"}
            </span>
          ) : (
            <span />
          )}
          <span className="sex__read">
            Read <Icon name="arrowRight" size={14} />
          </span>
        </span>
      </button>
    </li>
  );
}

/* An example, read in full: then used as it is, or edited in the chat */
function ExampleDialog({ t, ctx, onClose, booked }: { t: Template; ctx: Context; onClose: () => void; booked?: Booked }) {
  const ref = useRef<HTMLDialogElement>(null);
  const startTemplate = usePlanStore((s) => s.startTemplate);
  const restart = usePlanStore((s) => s.restart);
  const enter = usePlanStore((s) => s.enter);
  const setPrefill = usePlanStore((s) => s.setPrefill);
  const setExample = usePlanStore((s) => s.setExample);
  const built = t.build();
  const total = built.steps.reduce((sum, s) => sum + s.seconds, 0);
  const missing = t.needs.filter((d) => !ctx.labs.some((l) => l.domains.includes(d)));

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Labs that can run it: straight to the booking, the example is the plan.
  // Otherwise into the chat, where the assistant helps add what is missing.
  const useIt = () => {
    // Straight to booking: no questions, the example as it is
    startTemplate(t, ctx, missing.length > 0);
    if (missing.length > 0) return;
    setExample(t.id);
    continueToBooking();
  };

  const editInChat = () => {
    restart();
    enter();
    setPrefill(promptOf(t));
  };

  return (
    <dialog
      ref={ref}
      className="sread"
      aria-labelledby="sread-title"
      onClose={onClose}
      onClick={(e) => {
        // A click on the dimmed backdrop closes it
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className="sread__card">
        <header className="sread__head">
          <span className="sex__needs">
            {t.needs.map((d) => (
              <span key={d} className="sex__need">
                <Icon name={DOMAIN_ICON[d]} size={13} /> {DOMAIN_SHORT[d]}
              </span>
            ))}
          </span>
          <button type="button" className="close-btn" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="x" size={18} />
          </button>
        </header>
        <h2 id="sread-title" className="sread__title">
          {t.name}
        </h2>
        <p className="sread__goal">{built.goal || t.summary}</p>

        <div className="sread__body">
          <section>
            <h3>
              <Icon name="listChecks" size={16} /> What happens <small>{duration(total)}</small>
            </h3>
            <ol className="sread__steps">
              {built.steps.map((st) => (
                <li key={st.id}>
                  <span>{st.title}</span>
                  <small>{duration(st.seconds)}</small>
                </li>
              ))}
            </ol>
          </section>
          {built.conditions.length > 0 && (
            <section>
              <h3>
                <Icon name="warning" size={16} /> Caused on purpose
              </h3>
              <ul className="sread__list">
                {built.conditions.map((c) => {
                  const step = built.steps.find((st) => st.id === c.stepId);
                  return (
                    <li key={c.id}>
                      <Icon name={CONDITIONS[c.kind].icon} size={15} />
                      <span>
                        {CONDITIONS[c.kind].label} for {duration(c.forS)}
                        {step && <small> during "{step.title}"</small>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {built.criteria.length > 0 && (
            <section>
              <h3>
                <Icon name="seal" size={16} /> It passes if
              </h3>
              <ul className="sread__list">
                {built.criteria.map((c) => (
                  <li key={c.id}>
                    <Icon name="check" size={15} />
                    <span>{criterionText(c)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {booked ? (
          <p className="sex__fit sread__fit">
            <Icon name="calendarCheck" size={13} /> Booked: this is the test you're running
          </p>
        ) : ctx.labs.length > 0 && (
          <p className={`sex__fit sread__fit${missing.length ? " sex__fit--gap" : ""}`}>
            <Icon name={missing.length ? "info" : "check"} size={13} />
            {missing.length
              ? `Also needs ${missing.map((d) => NEED_LABEL[d]).join(" and ")}: the assistant helps you add it`
              : "Fits your labs: it goes straight to booking"}
          </p>
        )}

        <footer className="sread__foot">
          {booked ? (
            <button type="button" className="btn btn--primary" onClick={booked.onBooking}>
              Back to booking <Icon name="arrowRight" size={16} />
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--ghost" onClick={editInChat}>
                <Icon name="pencil" size={16} /> Edit in chat
              </button>
              <button type="button" className="btn btn--primary" onClick={useIt}>
                {missing.length === 0 ? "Use this example" : "Use and add labs"} <Icon name="arrowRight" size={16} />
              </button>
            </>
          )}
        </footer>
      </div>
    </dialog>
  );
}

function Gallery({ ctx, booked }: { ctx: Context; booked?: Booked }) {
  const saved = usePlanStore((s) => s.saved);
  // Kept in the store: going back from a booking reopens its example
  const readingId = usePlanStore((s) => s.reading);
  const setReadingId = usePlanStore((s) => s.setReading);
  const reading = [...saved, ...TEMPLATES].find((t) => t.id === readingId) ?? null;
  const setReading = (t: Template | null) => setReadingId(t?.id ?? null);
  const grid = (items: Template[]) => (
    <ul className="sexs">
      {items.map((t) => (
        <ExampleCard key={t.id} t={t} ctx={ctx} onOpen={() => setReading(t)} />
      ))}
    </ul>
  );
  return (
    <>
      {saved.length > 0 && (
        <section className="sblock" aria-labelledby="start-saved">
          <h2 id="start-saved" className="sblock__title">
            Saved by you
          </h2>
          {grid(saved)}
        </section>
      )}
      <section className="sblock" aria-labelledby="start-examples">
        {saved.length > 0 && (
          <h2 id="start-examples" className="sblock__title">
            Examples
          </h2>
        )}
        {grid(TEMPLATES)}
      </section>
      {reading && <ExampleDialog t={reading} ctx={ctx} onClose={() => setReading(null)} booked={booked} />}
    </>
  );
}

/** Opened from the breadcrumb once the test is booked: the plan and the
    booking can be looked at, a new way to start is not offered */
type Booked = { onPlan: () => void; onBooking: () => void };

export function PlanStart({ onOpenLabs, booked }: { onOpenLabs: () => void; booked?: Booked }) {
  const ctx = usePlanContext();
  const picking = usePlanStore((s) => s.picking);
  const setPicking = usePlanStore((s) => s.setPicking);
  const enter = usePlanStore((s) => s.enter);
  const startBlank = usePlanStore((s) => s.startBlank);
  const readDocument = usePlanStore((s) => s.readDocument);
  const restart = usePlanStore((s) => s.restart);
  const plan = usePlanStore((s) => s.plan);
  const file = useRef<HTMLInputElement>(null);

  // A new way to start replaces the plan in progress (the document, once one is picked)
  const choose = (way: Way["id"]) => {
    if (way !== "document" && way !== "template") restart();
    if (way === "assistant") {
      enter();
      window.setTimeout(() => document.getElementById("plan-composer")?.focus(), 50);
    }
    if (way === "template") setPicking(true);
    if (way === "document") file.current?.click();
    if (way === "blank") startBlank();
  };

  return (
    <div className="pstart2">
      <header className="pstart2__head">
        {picking && (
          <div className="pstart2__crumbs">
            <Crumbs
              items={[
                { label: "Tell us about your test", icon: "calendarCheck", onClick: () => setPicking(false) },
                { label: "Start from an example" },
              ]}
            />
          </div>
        )}
        <h1 className="title-xl">{picking ? "Start from an example" : "Tell us about your test"}</h1>
        {!picking && <Labs ctx={ctx} onOpenLabs={onOpenLabs} readOnly={booked !== undefined} />}
      </header>

      {picking ? (
        <Gallery ctx={ctx} booked={booked} />
      ) : (
        <>
          {plan && booked && (
            <div className="sresume">
              <span className="sresume__icon sresume__icon--ok" aria-hidden="true">
                <Icon name="calendarCheck" size={20} />
              </span>
              <span className="sresume__text">
                <strong>{plan.name || "Your test plan"}</strong>
                <small>Booked. The plan stays as it is while the booking runs.</small>
              </span>
              <button type="button" className="btn btn--ghost" onClick={booked.onPlan}>
                View the plan
              </button>
              <button type="button" className="btn btn--primary" onClick={booked.onBooking}>
                Back to booking <Icon name="arrowRight" size={15} />
              </button>
            </div>
          )}
          {plan && !booked && (
            <div className="sresume">
              <span className="sresume__icon" aria-hidden="true">
                <Icon name="listChecks" size={20} />
              </span>
              <span className="sresume__text">
                <strong>{plan.name || "Your test plan"}</strong>
                <small>Your plan in progress. Starting another way replaces it.</small>
              </span>
              <button type="button" className="btn btn--primary" onClick={enter}>
                Continue the plan <Icon name="arrowRight" size={15} />
              </button>
            </div>
          )}
          <section className="sblock" aria-labelledby="start-ways">
            <h2 id="start-ways" className="sblock__title">
              How would you like to start?
            </h2>
            <ul className="sways">
              {WAYS.map((w) => (
                <li key={w.id}>
                  <button type="button" className="sway" onClick={() => choose(w.id)} disabled={booked !== undefined}>
                    {w.id === "assistant" ? (
                      <span className="sway__icon sway__icon--brand">
                        <BrandMark size={48} />
                      </span>
                    ) : (
                      <span className="sway__icon">
                        <Icon name={w.icon} size={22} />
                      </span>
                    )}
                    <strong>{w.title}</strong>
                    <span>{w.text}</span>
                  </button>
                </li>
              ))}
            </ul>
            {booked ? (
              <p className="sblock__foot">Your test is booked. To plan another one, start a new project from All projects.</p>
            ) : (
            <p className="sblock__foot">
              No document at hand?{" "}
              <button type="button" className="slink" onClick={() => {
                  restart();
                  readDocument(SAMPLE_DOCUMENT, ctx);
                }}>
                Try our sample
              </button>
            </p>
            )}
            <input
              ref={file}
              type="file"
              accept=".pdf,.doc,.docx"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  restart();
                  readDocument(f.name, ctx);
                }
                e.target.value = "";
              }}
            />
          </section>
        </>
      )}
    </div>
  );
}
