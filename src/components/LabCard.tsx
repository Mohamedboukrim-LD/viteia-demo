import type { Testbed } from "../api/client";
import { DOMAIN_SHORT, headline, photoOf, slot } from "../data/look";
import { PROPOSAL } from "../data/proposal";
import { Icon } from "./icons";
import "./LabCard.css";

type Props = {
  testbed: Testbed;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  added: boolean;
  onToggleAdd: () => void;
};

const STATUS: Record<Testbed["status"], { text: string; tone: string }> = {
  online: { text: "Available", tone: "ok" },
  maintenance: { text: "Under maintenance", tone: "warn" },
  offline: { text: "Offline", tone: "off" },
};

/* The photo card of the selected lab (Figma, direction C, Discover): the
   place, the delay it guarantees as a big number, why it fits, and a cobalt
   panel with the slot and the equipment. Content from GET /testbeds; the slot
   is the demo's booking window. "Add to your request" puts the lab in the
   request (and takes it out again); a lab that is not online cannot be
   added. */
export function LabCard({ testbed: t, onClose, onPrev, onNext, added, onToggleAdd }: Props) {
  const photo = photoOf(t.id);
  const big = headline(t);
  const status = STATUS[t.status] ?? STATUS.offline;
  const engines = t.engines.map((e) => e.charAt(0).toUpperCase() + e.slice(1)).join(", ");

  return (
    <article className="lab glass" aria-label={t.name}>
      <div className="lab__photo">
        {photo ? <img src={photo} alt="" /> : <span className="lab__nophoto" />}
        <button type="button" className="lab__round lab__close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={16} />
        </button>
        <div className="lab__title">
          <h2>{t.name}</h2>
        </div>
        <span className="lab__arrows">
          <button type="button" className="lab__round" onClick={onPrev} aria-label="Previous lab">
            <Icon name="caretLeft" size={16} />
          </button>
          <button type="button" className="lab__round" onClick={onNext} aria-label="Next lab">
            <Icon name="caretRight" size={16} />
          </button>
        </span>
      </div>

      <div className="lab__body">
        <div className="lab__head">
          {big && (
            <div>
              <span className="lab__biglabel">{big.label}</span>
              <span className="lab__big">
                {big.value}
                <small>{big.unit}</small>
              </span>
            </div>
          )}
          <span className={`status status--${status.tone}`}>{status.text}</span>
        </div>
        {t.description && <p className="lab__why">{t.description}</p>}
        <div className="lab__tags">
          {t.domains.map((d) => (
            <span key={d} className="tag">
              {DOMAIN_SHORT[d]}
            </span>
          ))}
        </div>
      </div>

      <div className="lab__panel">
        <p className="lab__slot">
          <Icon name="calendar" size={16} /> Next free slot · {slot(PROPOSAL.window.start)}
        </p>
        <dl>
          {engines && (
            <div>
              <dt>Engines</dt>
              <dd>{engines}</dd>
            </div>
          )}
          {t.qos.minFrameRate != null && (
            <div>
              <dt>Frame rate</dt>
              <dd>≥ {t.qos.minFrameRate} fps</dd>
            </div>
          )}
          {t.conformance && (
            <div>
              <dt>Conformance tests</dt>
              <dd>
                {t.conformance.passed}/{t.conformance.total}
              </dd>
            </div>
          )}
        </dl>
        <button
          type="button"
          className={`lab__add${added ? " lab__add--on" : ""}`}
          aria-pressed={added}
          disabled={t.status !== "online"}
          onClick={onToggleAdd}
        >
          {t.status !== "online" ? (
            "Not bookable right now"
          ) : added ? (
            <>
              <span className="lab__add-done">
                <Icon name="check" size={16} /> Added to your request
              </span>
              <span className="lab__add-undo">
                <Icon name="x" size={16} /> Remove from request
              </span>
            </>
          ) : (
            <>
              <Icon name="plus" size={16} /> Add to your request
            </>
          )}
        </button>
      </div>
    </article>
  );
}
