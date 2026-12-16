import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { pickAnswer, pickAnswers, planContext, usePlanContext } from "../../plan/actions";
import { questionFor, type QuestionId } from "../../plan/questions";
import { usePlanStore } from "../../store/planStore";
import { Icon } from "../icons";
import "./QuestionCard.css";

/* One question about the plan, like Claude asking before it starts: a few
   answers to pick (the suggested one first), a box for one's own, and a way
   to take the suggestions for the rest. One answer: a click sends it (or
   its number on the keyboard). Several: tick them, then Continue. */
export function QuestionCard({ id }: { id: QuestionId }) {
  const navigate = useNavigate();
  const ctx = usePlanContext();
  const asked = usePlanStore((s) => s.asked);
  const total = usePlanStore((s) => s.total);
  const ask = usePlanStore((s) => s.ask);
  const skip = usePlanStore((s) => s.skipQuestions);
  // The question as it opened: its answers keep their ids while it is open
  const [q] = useState(() => questionFor(id, usePlanStore.getState().plan!, planContext()));
  const [picked, setPicked] = useState<string[]>(q.picked);
  const [own, setOwn] = useState("");

  const send = (i: number) => {
    const option = q.options[i];
    if (!option) return;
    if (q.multi) setPicked((p) => (p.includes(option.id) ? p.filter((x) => x !== option.id) : [...p, option.id]));
    else pickAnswer(option, navigate);
  };
  const sendMany = () => {
    const plan = usePlanStore.getState().plan;
    if (plan && picked.length >= q.min) pickAnswers(q, picked, plan);
  };
  const sendOwn = () => {
    const t = own.trim();
    if (t) ask(t, ctx);
  };

  // 1–4 on the keyboard pick an answer
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) {
        e.preventDefault();
        send(n - 1);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  return (
    <div className="qcard" role="group" aria-label={q.text}>
      <div className="qcard__head">
        <span className="qcard__tag">{q.header}</span>
        {total > 1 && (
          <span className="qcard__count">
            {asked} of {total}
          </span>
        )}
        {q.multi && <span className="qcard__hint">Pick any</span>}
      </div>

      {q.note && (
        <p className={`qcard__note qcard__note--${q.note.tone}`}>
          <Icon name={q.note.tone === "warn" ? "warning" : "sparkle"} size={14} />
          <span>{q.note.text}</span>
        </p>
      )}

      <ul className="qcard__opts">
        {q.options.map((o, i) => {
          const on = q.multi && picked.includes(o.id);
          return (
            <li key={o.id}>
              <button
                type="button"
                className={`qcard__opt${on ? " qcard__opt--on" : ""}${o.warn ? " qcard__opt--warn" : ""}`}
                aria-pressed={q.multi ? on : undefined}
                onClick={() => send(i)}
              >
                <span className={`qcard__key${q.multi ? " qcard__key--box" : ""}`} aria-hidden="true">
                  {q.multi ? on && <Icon name="check" size={14} weight="bold" /> : i + 1}
                </span>
                <span className="qcard__text">
                  <span className="qcard__label">{o.label}</span>
                  {o.detail && <span className="qcard__detail">{o.detail}</span>}
                  {o.warn && (
                    <span className="qcard__warn">
                      <Icon name="warning" size={13} /> {o.warn}
                    </span>
                  )}
                </span>
                {o.suggested ? (
                  <span className="qcard__suggested">Suggested</span>
                ) : (
                  o.drafted && (
                    <span className="qcard__drafted">
                      <Icon name="sparkle" size={11} /> AI-drafted
                    </span>
                  )
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {q.other !== null && (
        <form
          className="qcard__own"
          onSubmit={(e) => {
            e.preventDefault();
            sendOwn();
          }}
        >
          <Icon name="pencil" size={15} />
          <input value={own} placeholder={q.other} aria-label={q.other} onChange={(e) => setOwn(e.target.value)} />
          <button type="submit" className="qcard__send" aria-label="Send your answer" disabled={own.trim() === ""}>
            <Icon name="arrowRight" size={15} />
          </button>
        </form>
      )}

      {q.fine && (
        <p className="qcard__fine">
          <Icon name="lock" size={13} />
          <span>{q.fine}</span>
        </p>
      )}

      {(total > 1 || q.multi) && (
        <div className="qcard__foot">
          {total > 1 && (
            <button type="button" className="qcard__skip" onClick={() => skip(ctx)}>
              Skip to the summary
            </button>
          )}
          {q.multi && (
            <button type="button" className="btn btn--primary qcard__go" onClick={sendMany} disabled={picked.length < q.min}>
              Continue <Icon name="arrowRight" size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
