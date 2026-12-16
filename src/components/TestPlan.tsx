import type { ReactNode } from "react";
import type { Booking, BookingRequest, Experiment, Testbed } from "../api/client";
import { countryName, photoOf } from "../data/look";
import { CAPABILITY_LABEL } from "../data/proposal";
import { USE_LABEL } from "../plan/model";
import { Icon } from "./icons";
import "./TestPlan.css";

type Props = {
  proposal: BookingRequest;
  testbeds: Testbed[];
  booking: Booking | null;
  experiment: Experiment | null;
  bookingPending: boolean;
  startPending: boolean;
  uploading: boolean;
  onBook: () => void;
  onStart: () => void;
  /** Once the experiment has started: on to the test (scene 3) */
  onOpenTest?: () => void;
  /** The plan this booking comes from: its name, goal and course in one line */
  summary?: { name: string; goal: string; detail: string };
  /** Back to the plan, to change it before booking */
  onAdjust?: () => void;
  /** "Confirm booking" running on to the test: the step under way */
  progress?: string;
  /** What the user brings: a row after the labs (the checklist once booked) */
  bring?: { label: string; content: ReactNode };
  /** Everything the user brings is at the labs: the test can start */
  canStart?: boolean;
};

function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/* A capability the demo has no name for (cap-<lab>-<use>, made from the
   plan): named after what it is used for */
function capabilityLabel(id: string) {
  if (CAPABILITY_LABEL[id]) return CAPABILITY_LABEL[id];
  const use = (Object.keys(USE_LABEL) as (keyof typeof USE_LABEL)[]).find((d) => id.endsWith(`-${d}`));
  return use ? USE_LABEL[use] : id;
}

function length(startIso: string, endIso: string) {
  const minutes = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60000);
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours} ${hours === 1 ? "hour" : "hours"}` : `${hours.toFixed(1)} hours`;
}

/* The booking request, read like a checkout: the test on top, then its
   details as labelled rows (labs with their photos, the window, what is
   guaranteed, written as sentences from the requested QoS: T3.3), and one
   footer with where the booking stands and the next action. Left out on
   purpose: the cost. The prototype's steps: book (POST /bookings) and start
   (POST /assets, /experiments, /start). */
export function TestPlan({ proposal, testbeds, booking, experiment, bookingPending, startPending, uploading, onBook, onStart, onOpenTest, summary, onAdjust, progress, bring, canStart = true }: Props) {
  const ids = [...new Set(proposal.resources.map((r) => r.testbedId))];
  const lab = (id: string) => testbeds.find((t) => t.id === id);
  const qos = proposal.qos;
  const guarantees = [
    qos?.maxLatencyMs != null && `Network delay stays under ${qos.maxLatencyMs} ms`,
    qos?.minFrameRate != null && `The VR view stays smooth at ${qos.minFrameRate} frames per second`,
  ].filter((g): g is string => Boolean(g));

  return (
    <article className="tplan">
      <header className="tplan__head">
        <p className="tplan__eyebrow">{booking ? "Your booking" : "Review and book"}</p>
        <h2 className="tplan__title">{summary?.name ?? "Your test plan"}</h2>
        {summary?.goal && <p className="tplan__goal">{summary.goal}</p>}
        {summary?.detail && <p className="tplan__meta">{summary.detail}</p>}
      </header>

      <dl className="tplan__rows">
        <div className="tplan__row">
          <dt>{ids.length === 1 ? "Lab" : "Labs"}</dt>
          <dd>
            <ul className="tplan__labs">
              {ids.map((id) => {
                const t = lab(id);
                const photo = photoOf(id);
                const items = proposal.resources
                  .filter((r) => r.testbedId === id)
                  .map((r) => `${r.quantity} × ${capabilityLabel(r.capabilityId)}`);
                return (
                  <li key={id} className="tplan__lab">
                    {photo ? (
                      <img src={photo} alt="" className="tplan__thumb" />
                    ) : (
                      <span className="tplan__thumb tplan__thumb--icon">
                        <Icon name={t?.domains.includes("robotics") ? "robot" : "antenna"} size={20} />
                      </span>
                    )}
                    <span className="tplan__lab-text">
                      <strong>{t?.name ?? id}</strong>
                      {t && (
                        <span className="tplan__soft">
                          {t.location.city}, {countryName(t.location.country)}
                        </span>
                      )}
                      <span className="tplan__faint">{items.join(" · ")}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </dd>
        </div>

        {bring && (
          <div className="tplan__row">
            <dt>{bring.label}</dt>
            <dd>{bring.content}</dd>
          </div>
        )}

        <div className="tplan__row">
          <dt>When</dt>
          <dd>
            <strong>{day(proposal.window.start)}</strong>
            <span className="tplan__soft">
              {time(proposal.window.start)} – {time(proposal.window.end)} UTC · {length(proposal.window.start, proposal.window.end)}
            </span>
          </dd>
        </div>

        {guarantees.length > 0 && (
          <div className="tplan__row">
            <dt>Guaranteed</dt>
            <dd>
              <ul className="tplan__checks">
                {guarantees.map((g) => (
                  <li key={g}>
                    <Icon name="check" size={16} /> {g}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>

      <footer className="tplan__foot">
        <span className="tplan__actions">
          {progress ? (
            <button type="button" className="btn btn--primary" disabled aria-live="polite">
              <span className="tplan__spinner" aria-hidden="true" /> {progress}
            </button>
          ) : (
            <>
              {!booking && onAdjust && (
                <button type="button" className="btn btn--ghost" onClick={onAdjust}>
                  Adjust plan
                </button>
              )}
              {!booking && (
                <button type="button" className="btn btn--primary" onClick={onBook} disabled={bookingPending}>
                  {bookingPending ? "Booking…" : "Confirm booking"}
                </button>
              )}
              {booking && !experiment && (
                <button type="button" className="btn btn--primary" onClick={onStart} disabled={startPending || !canStart}>
                  {startPending ? (uploading ? "Handing your files to the labs…" : "Starting…") : "Start testing"}
                  {!startPending && <Icon name="arrowRight" size={16} />}
                </button>
              )}
              {experiment && onOpenTest && (
                <button type="button" className="btn btn--primary" onClick={onOpenTest}>
                  Start testing <Icon name="arrowRight" size={16} />
                </button>
              )}
            </>
          )}
        </span>
      </footer>
    </article>
  );
}
