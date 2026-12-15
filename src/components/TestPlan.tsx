import type { Booking, BookingRequest, Experiment, Testbed } from "../api/client";
import { countryName, photoOf } from "../data/look";
import { CAPABILITY_LABEL } from "../data/proposal";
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
};

function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/* The booking request as the design's "test plan" (Figma, direction C,
   "Book"): the labs with their photos, the window, and what is guaranteed,
   written as sentences from the requested QoS (T3.3: latency guarantees,
   frame rate requirements). Left out on purpose: the cost. "Adjust" is drawn,
   without a function. Then the prototype's steps: book (POST /bookings) and
   start (POST /assets, /experiments, /start). */
export function TestPlan({ proposal, testbeds, booking, experiment, bookingPending, startPending, uploading, onBook, onStart }: Props) {
  const ids = [...new Set(proposal.resources.map((r) => r.testbedId))];
  const lab = (id: string) => testbeds.find((t) => t.id === id);

  return (
    <article className="plan card">
      <div className="plan__photos">
        {ids.slice(0, 2).map((id) => {
          const photo = photoOf(id);
          return photo ? <img key={id} src={photo} alt="" /> : <span key={id} className="plan__nophoto" />;
        })}
      </div>

      <div className="plan__body">
        <header className="plan__head">
          <h2>Your test plan</h2>
          <span className="badge badge--action">
            <Icon name="shield" size={14} /> All needs met
          </span>
        </header>

        <ul className="plan__rows">
          {ids.map((id) => {
            const t = lab(id);
            const items = proposal.resources
              .filter((r) => r.testbedId === id)
              .map((r) => `${r.quantity} × ${CAPABILITY_LABEL[r.capabilityId] ?? r.capabilityId}`);
            return (
              <li key={id}>
                <span className="plan__icon">
                  <Icon name={t?.domains.includes("robotics") ? "robot" : "antenna"} />
                </span>
                <span>
                  <strong>
                    {t?.name ?? id}
                    {t && <> · {countryName(t.location.country)}</>}
                  </strong>
                  <small>{items.join(" + ")}</small>
                </span>
              </li>
            );
          })}
          <li>
            <span className="plan__icon">
              <Icon name="calendar" />
            </span>
            <span>
              <strong>{day(proposal.window.start)}</strong>
              <small>
                {time(proposal.window.start)} – {time(proposal.window.end)} (UTC)
              </small>
            </span>
          </li>
        </ul>

        {proposal.qos && (
          <div className="plan__guarantees">
            <p className="label">What we guarantee</p>
            {proposal.qos.maxLatencyMs != null && (
              <p>
                <Icon name="check" size={16} /> Your commands reach the robot in under {proposal.qos.maxLatencyMs} ms
              </p>
            )}
            {proposal.qos.minFrameRate != null && (
              <p>
                <Icon name="check" size={16} /> The VR view stays smooth at {proposal.qos.minFrameRate} frames per second
              </p>
            )}
          </div>
        )}

        <div className="plan__actions">
          {!booking && (
            <>
              <button type="button" className="btn btn--primary plan__main" onClick={onBook} disabled={bookingPending}>
                <Icon name="check" /> {bookingPending ? "Booking…" : "Confirm booking"}
              </button>
              <span className="btn">Adjust</span>
            </>
          )}
          {booking && (
            <span className="plan__done">
              <Icon name="check" size={16} /> Booking {booking.id}: {booking.status}
            </span>
          )}
          {booking && !experiment && (
            <button type="button" className="btn btn--primary plan__main" onClick={onStart} disabled={startPending}>
              <Icon name="arrowRight" />
              {startPending ? (uploading ? "Uploading the site model…" : "Starting…") : "Start the experiment"}
            </button>
          )}
          {experiment && (
            <span className="plan__done">
              <Icon name="check" size={16} /> Experiment {experiment.id}: {experiment.status}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
