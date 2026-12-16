import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { continueToBooking, planContext, runChip, usePlanContext } from "../../plan/actions";
import { EXAMPLE_PROMPTS, type Chip } from "../../plan/assistant";
import { SECTIONS, missingForBooking, readyToBook, sectionDone, uncovered, type Plan } from "../../plan/model";
import { useDemoStore } from "../../store/demoStore";
import { usePlanStore } from "../../store/planStore";
import { BrandMark } from "../BrandMark";
import { Icon } from "../icons";
import { ItemPanel } from "./BringPanel";
import { PlanCard } from "./PlanCard";
import { QuestionCard } from "./QuestionCard";
import "./PlanChat.css";

/* The conversation of "Tell us about your test", in one column like a chat
   with Claude: the assistant drafts the plan from a description or a
   document, changes one part on request, and follows the user's own edits
   (quiet notes in the log). The plan itself is a card in the conversation;
   its progress and "Continue to booking" sit above the message box. */

function Dock({ plan }: { plan: Plan }) {
  const reviews = usePlanStore((s) => s.reviews);
  const busy = usePlanStore((s) => s.busy);
  const drafting = usePlanStore((s) => s.pending.length > 0);
  const ready = readyToBook(plan);
  const missing = missingForBooking(plan);
  const done = SECTIONS.filter((s) => sectionDone(plan, s.id)).length;
  return (
    <div className={`pdock${ready ? " pdock--ready" : ""}`}>
      <span className="pdock__prog" role="img" aria-label={`${done} of ${SECTIONS.length} parts of the plan complete`}>
        {SECTIONS.map((s) => {
          const status =
            reviews[s.id] !== undefined
              ? "review"
              : s.id === "labs" && uncovered(plan).length
                ? "gap"
                : sectionDone(plan, s.id)
                  ? "done"
                  : "empty";
          return <i key={s.id} className={`pdock__seg pdock__seg--${status}`} />;
        })}
      </span>
      <span className="pdock__text">
        {ready ? (
          <>
            <Icon name="seal" size={16} /> Ready to book
          </>
        ) : (
          <>To continue, add {missing.join(", ").replace(/, ([^,]*)$/, " and $1")}.</>
        )}
      </span>
      <button type="button" className="btn btn--primary pdock__go" disabled={!ready || drafting || busy !== null} onClick={continueToBooking}>
        Continue to booking <Icon name="arrowRight" size={16} />
      </button>
    </div>
  );
}
export function PlanChat({ locked, onBack }: { locked: boolean; onBack?: () => void }) {
  const navigate = useNavigate();
  const ctx = usePlanContext();
  const chat = usePlanStore((s) => s.chat);
  const busy = usePlanStore((s) => s.busy);
  const autoType = usePlanStore((s) => s.autoType);
  const setAutoType = usePlanStore((s) => s.setAutoType);
  const ask = usePlanStore((s) => s.ask);
  const readDocument = usePlanStore((s) => s.readDocument);
  const requestLabIds = useDemoStore((s) => s.requestLabIds);
  const plan = usePlanStore((s) => s.plan);
  // A suggestion already taken shows as done
  const taken = ({ action: a }: Chip): boolean => {
    switch (a.kind) {
      case "add-lab":
        return requestLabIds.includes(a.labId);
      case "criterion":
        return plan?.criteria.some((x) => x.metric === a.criterion.metric) ?? false;
      case "simulate":
        return plan?.labs.some((l) => l.labId === a.labId && l.mode === "simulated") ?? false;
      default:
        return false;
    }
  };
  const name = useDemoStore((s) => s.principal?.displayName ?? "Eleanor Hughes").split(" ")[0];
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const asking = usePlanStore((s) => s.asking);
  const summed = chat.some((m) => m.from === "plan");
  // The open question is the last one asked
  const lastQuestion = [...chat].reverse().find((m) => m.from === "question")?.id;
  const prefill = usePlanStore((s) => s.prefill);
  const setPrefill = usePlanStore((s) => s.setPrefill);

  // "Edit in chat" on an example: its description waits in the box
  useEffect(() => {
    if (prefill === null) return;
    const id = window.setTimeout(() => {
      setDraft(prefill);
      setPrefill(null);
      const el = box.current;
      if (el) {
        el.focus();
        el.setSelectionRange(prefill.length, prefill.length);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [prefill, setPrefill]);

  // The box grows with its text, up to about eight lines
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  // The newest message stays in view
  useEffect(() => {
    // The page scrolls, not the log
    const page = log.current?.closest<HTMLElement>(".request--chat");
    page?.scrollTo({ top: page.scrollHeight, behavior: "smooth" });
  }, [chat.length, busy, asking]);

  // The director types its request into the box, then sends it
  useEffect(() => {
    if (!autoType) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setDraft(autoType.slice(0, i));
      if (i >= autoType.length) {
        window.clearInterval(id);
        window.setTimeout(() => {
          setDraft("");
          setAutoType(null);
          ask(autoType, planContext());
        }, 350);
      }
    }, 22);
    return () => window.clearInterval(id);
  }, [autoType, setAutoType, ask]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t || busy !== null || locked) return;
    ask(t, planContext());
    setDraft("");
  };

  return (
    <div className="pchat">
      <div className="pchat__log" ref={log} aria-live="polite">
        {chat.length === 0 && (
          <div className="pchat__msg pchat__msg--assistant pchat__welcome">
            <span className="pchat__mark" aria-hidden="true">
              <BrandMark size={32} />
            </span>
            <div className="pchat__body">
              <p className="pchat__lead">Hi {name}, let's build your test plan.</p>
              <p className="pchat__text">
                Tell me what you want to test in your own words, like you'd explain it to a colleague. I'll write
                the plan here and ask about anything missing. Not sure how to put it? Pick one of these:
              </p>
              <div className="pchat__chips">
                {EXAMPLE_PROMPTS.map((p) => (
                  <button key={p} type="button" className="pchat__chip" onClick={() => send(p)} disabled={locked}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {chat.map((m) =>
          m.from === "plan" ? (
            <div key={m.id} className="pchat__plan">
              <PlanCard locked={locked} />
            </div>
          ) : m.from === "question" && m.question ? (
            <div key={m.id} className="pchat__msg pchat__msg--assistant pchat__msg--question">
              <span className="pchat__mark" aria-hidden="true">
                <BrandMark size={32} />
              </span>
              <div className="pchat__body">
                <p className="pchat__lead">{m.text}</p>
                {!locked && asking === m.question && m.id === lastQuestion && <QuestionCard id={m.question} />}
              </div>
            </div>
          ) : m.from === "item" && m.item ? (
            <div key={m.id} className="pchat__msg pchat__msg--assistant">
              <span className="pchat__mark" aria-hidden="true">
                <BrandMark size={32} />
              </span>
              <div className="pchat__body">
                <ItemPanel itemId={m.item} labs={ctx.labs} />
              </div>
            </div>
          ) : m.from === "note" ? (
            <p key={m.id} className="pchat__note">
              <Icon name="pencil" size={13} /> {m.text} <span>The assistant sees your changes.</span>
            </p>
          ) : m.from === "user" ? (
            <div key={m.id} className="pchat__msg pchat__msg--user">
              <p className="pchat__bubble">{m.text}</p>
              {m.file && (
                <span className="pchat__file">
                  <Icon name="fileText" size={16} /> {m.file}
                </span>
              )}
            </div>
          ) : (
            <div key={m.id} className="pchat__msg pchat__msg--assistant">
              <span className="pchat__mark" aria-hidden="true">
                <BrandMark size={32} />
              </span>
              <div className="pchat__body">
                {m.lead && <p className="pchat__lead">{m.lead}</p>}
                <p className="pchat__text">{m.text}</p>
                {m.chips && m.chips.length > 0 && (
                  <div className="pchat__chips">
                    {m.chips.map((c) => {
                      const done = taken(c);
                      return (
                        <button
                          key={c.label}
                          type="button"
                          className={`pchat__chip${c.action.kind === "prompt" ? "" : " pchat__chip--do"}${done ? " pchat__chip--done" : ""}`}
                          disabled={locked || busy !== null || done}
                          onClick={() => runChip(c.action, navigate)}
                        >
                          {c.action.kind !== "prompt" && (
                            <Icon name={done ? "check" : c.action.kind === "open-labs" ? "compass" : "plus"} size={14} />
                          )}
                          {c.label}
                          {done && <span className="sr-only"> (done)</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ),
        )}

        {busy !== null && (
          <div className="pchat__msg pchat__msg--assistant pchat__busy">
            <span className="pchat__mark" aria-hidden="true">
              <BrandMark size={32} />
            </span>
            <p className="pchat__text">
              <span className="pchat__dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {busy}
            </p>
          </div>
        )}
      </div>

      <div className="pchat__foot">
      {plan && !locked && summed && !asking && <Dock plan={plan} />}
      {locked && onBack && (
        <div className="pdock pdock--ready">
          <span className="pdock__text">
            <Icon name="calendarCheck" size={16} /> Booked. The plan stays as it is while the booking runs.
          </span>
          <button type="button" className="btn btn--primary pdock__go" onClick={onBack}>
            Back to booking <Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}

      {!(locked && onBack) && (
      <form
        className="pchat__input"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <textarea
          ref={box}
          id="plan-composer"
          rows={1}
          aria-label="Describe your test or ask the assistant"
          placeholder={
            locked ? "Your plan is with the booking" : asking ? "Or type your own answer…" : "Describe your test, or ask for a change…"
          }
          value={draft}
          disabled={locked}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter starts a new line
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(draft);
            }
          }}
        />
        <input
          ref={file}
          type="file"
          accept=".pdf,.doc,.docx"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) readDocument(f.name, planContext());
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="pchat__attach"
          aria-label="Upload a document (PDF or Word)"
          data-tip="Upload a document"
          disabled={locked || busy !== null}
          onClick={() => file.current?.click()}
        >
          <Icon name="paperclip" />
        </button>
        <button type="submit" className="btn btn--ink" disabled={locked || busy !== null || draft.trim() === ""}>
          <Icon name="send" /> Send
        </button>
      </form>
      )}
      </div>
    </div>
  );
}
