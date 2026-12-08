import { useState } from "react";
import { dateOf, daysBetween, isoOf, MONTHS, rangeLabel, type DateRange } from "../data/dates";
import { Icon } from "./icons";
import "./RangeCalendar.css";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/* A small date-range calendar (the "When" menu's "Pick dates"). One month
   at a time, weeks start on Monday; past days are off. The first click sets
   the first day, the second the last (a day before the first starts over);
   while choosing the last day, the range follows the pointer. */

export function RangeCalendar({ value, onApply, onCancel }: { value: DateRange | null; onApply: (range: DateRange) => void; onCancel: () => void }) {
  const [today] = useState(() => isoOf(new Date()));
  const [from, setFrom] = useState<string | null>(value?.from ?? null);
  const [to, setTo] = useState<string | null>(value?.to ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const [month, setMonth] = useState(() => {
    const d = dateOf(value?.from ?? today);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const canGoBack = isoOf(month) < today.slice(0, 8) + "01";
  const shift = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));

  // Six weeks from the Monday on or before the 1st
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - offset + i));

  // The range drawn: the chosen one, or the one following the pointer
  const end = to ?? (from && hover && hover > from ? hover : null);

  const pick = (iso: string) => {
    if (!from || to || iso < from) {
      setFrom(iso);
      setTo(null);
    } else {
      setTo(iso);
    }
  };

  const hint = !from ? "Choose the first day" : !to ? "Now the last day" : `${rangeLabel({ from, to })} · ${daysBetween(from, to)} days`;

  return (
    <div className="cal" onPointerLeave={() => setHover(null)}>
      <div className="cal__head">
        <button type="button" className="cal__nav" aria-label="Previous month" disabled={!canGoBack} onClick={() => shift(-1)}>
          <Icon name="caretLeft" size={16} />
        </button>
        <span className="cal__month" aria-live="polite">
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </span>
        <button type="button" className="cal__nav" aria-label="Next month" onClick={() => shift(1)}>
          <Icon name="caretRight" size={16} />
        </button>
      </div>

      <div className="cal__grid" role="grid" aria-label={`${MONTHS[month.getMonth()]} ${month.getFullYear()}`}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="cal__weekday" aria-hidden="true">
            {w}
          </span>
        ))}
        {cells.map((d) => {
          const iso = isoOf(d);
          const past = iso < today;
          const outside = d.getMonth() !== month.getMonth();
          const isStart = iso === from;
          const isEnd = iso === end;
          const inRange = Boolean(from && end && iso > from && iso < end);
          const classes = [
            "cal__day",
            outside && "cal__day--outside",
            iso === today && "cal__day--today",
            inRange && "cal__day--range",
            isStart && "cal__day--start",
            isEnd && "cal__day--end",
            isStart && end && "cal__day--has-end",
            !to && isEnd && "cal__day--preview",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={iso}
              type="button"
              className={classes}
              disabled={past}
              aria-pressed={isStart || iso === to || inRange}
              aria-label={d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              onClick={() => pick(iso)}
              onPointerEnter={() => setHover(iso)}
            >
              <span>{d.getDate()}</span>
            </button>
          );
        })}
      </div>

      <div className="cal__foot">
        <span className="cal__hint">{hint}</span>
        <span className="cal__actions">
          <button type="button" className="cal__btn" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="cal__btn cal__btn--primary"
            disabled={!from}
            onClick={() => from && onApply({ from, to: to ?? from })}
          >
            Apply
          </button>
        </span>
      </div>
    </div>
  );
}
