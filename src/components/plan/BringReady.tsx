import { useEffect } from "react";
import type { Testbed } from "../../api/client";
import { DELIVERY, arriveBy, itemIcon, theItem, checkItem, readinessOf, remindOn, sampleFile, shortDay, shortName, type Item } from "../../plan/bring";
import { usePlanStore } from "../../store/planStore";
import { Icon } from "../icons";
import "./BringPanel.css";
import "./BringReady.css";

/* "What I'm bringing" on the booking. Before booking: one line per thing,
   how it travels and where. Once booked: the checklist for test day, with
   the one action each line needs (upload, test the connection, ship, check
   in); the test can start when every line is green. All simulated. */

export function BringLines({ items, labs }: { items: Item[]; labs: Testbed[] }) {
  return (
    <ul className="bready__lines">
      {items.map((i) => {
        const lab = labs.find((l) => l.id === i.labId);
        const ok = checkItem(i, labs).ok;
        return (
          <li key={i.id}>
            <span className="bready__icon" aria-hidden="true">
              <Icon name={itemIcon(i)} size={16} />
            </span>
            <span className="bready__text">
              <strong>{i.name}</strong>
              <span>
                {DELIVERY[i.delivery].verb} {lab ? lab.name : "a lab"}
              </span>
            </span>
            <span className={`bready__dot bready__dot--${ok ? "ready" : "failed"}`} aria-label={ok ? "Checked" : "Needs a fix"}>
              <Icon name={ok ? "check" : "warning"} size={12} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Action({ item, labs, testDay }: { item: Item; labs: Testbed[]; testDay: string }) {
  const upload = usePlanStore((s) => s.uploadItem);
  const test = usePlanStore((s) => s.testLink);
  const ship = usePlanStore((s) => s.shipItem);
  const checkIn = usePlanStore((s) => s.checkInItem);
  const edit = usePlanStore((s) => s.editItem);
  const r = readinessOf(item, labs, testDay);
  const check = checkItem(item, labs);
  if (r.state === "ready") return null;
  if ("fix" in check && check.fix) {
    const fix = check.fix;
    return (
      <button type="button" className="bitem__fix" onClick={() => edit(item.id, fix.patch)}>
        {fix.label}
      </button>
    );
  }
  if (r.state === "busy") {
    const f = item.file;
    return f?.state === "uploading" ? (
      <span className="bready__bar" aria-hidden="true">
        <i style={{ width: `${f.progress * 100}%` }} />
      </span>
    ) : null;
  }
  switch (item.delivery) {
    // Simulated: a press does it (a sample file; a test that passes)
    case "upload":
      return (
        <button type="button" className="btn btn--ghost bitem__btn" onClick={() => upload(item.id, sampleFile(item))}>
          <Icon name="upload" size={14} /> Upload
        </button>
      );
    case "remote":
      return (
        <button type="button" className="btn btn--ghost bitem__btn" onClick={() => test(item.id, true)}>
          <Icon name={r.state === "failed" ? "restart" : "pulse"} size={14} /> {r.state === "failed" ? "Test again" : "Test connection"}
        </button>
      );
    case "ship":
      return (
        <button type="button" className="btn btn--ghost bitem__btn" onClick={() => ship(item.id)}>
          <Icon name="package" size={14} /> Mark as shipped
        </button>
      );
    case "carry":
      return (
        <button type="button" className="btn btn--ghost bitem__btn" onClick={() => checkIn(item.id)}>
          <Icon name="check" size={14} /> Check in
        </button>
      );
  }
}

const STATE_ICON = { ready: "check", failed: "warning", todo: null, busy: null } as const;

export function BringChecklist({ items, labs, testDay }: { items: Item[]; labs: Testbed[]; testDay: string }) {
  const install = usePlanStore((s) => s.installItem);
  // Once booked, the labs install what was uploaded
  useEffect(() => {
    for (const i of items) if (i.file?.state === "uploaded") install(i.id);
  }, [items, install]);

  const states = items.map((i) => readinessOf(i, labs, testDay));
  const ready = states.filter((r) => r.state === "ready").length;
  const all = ready === items.length;
  const waiting = items.filter((i) => i.delivery === "ship" && i.parcel?.state !== "arrived");
  const lab = (i: Item) => labs.find((l) => l.id === i.labId);

  return (
    <div className="bready">
      <div className="bready__head">
        <strong>{all ? "Everything is ready" : `${ready} of ${items.length} ready`}</strong>
        <span className="bready__segs" aria-hidden="true">
          {states.map((r, n) => (
            <i key={items[n].id} className={`bready__seg bready__seg--${r.state}`} />
          ))}
        </span>
      </div>

      <ul className="bready__list">
        {items.map((i, n) => {
          const r = states[n];
          const icon = STATE_ICON[r.state];
          return (
            <li key={i.id} className={`bready__item bready__item--${r.state}`}>
              <span className={`bready__dot bready__dot--${r.state}`} aria-label={r.state === "ready" ? "Ready" : r.state === "failed" ? "Needs attention" : r.state === "busy" ? "In progress" : "To do"}>
                {icon && <Icon name={icon} size={12} />}
              </span>
              <span className="bready__text">
                <strong>{r.text}</strong>
                {r.detail && <span>{r.detail}</span>}
              </span>
              <span className="bready__action">
                <Action item={i} labs={labs} testDay={testDay} />
              </span>
            </li>
          );
        })}
      </ul>

      {waiting.length > 0 && (
        <p className="bready__note">
          <Icon name="bell" size={14} />
          <span>
            We'll remind you on {shortDay(remindOn(testDay))} if {waiting.length === 1 ? `${theItem(waiting[0])} hasn't` : "they haven't"} arrived
            {waiting.length === 1 && lab(waiting[0]) ? ` at ${shortName(lab(waiting[0])!)}` : ""}. It has to be there by {shortDay(arriveBy(testDay))}.
          </span>
        </p>
      )}
      <p className="bready__note">
        <Icon name={all ? "check" : "lock"} size={14} />
        <span>{all ? "You can start the test." : "Start testing unlocks when every line is green."}</span>
      </p>
    </div>
  );
}
