import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Domain } from "../api/client";
import { DOMAIN_LABEL, DOMAIN_WORD } from "../data/look";
import { useDemoStore, type When } from "../store/demoStore";
import { Icon } from "./icons";
import { rangeLabel } from "../data/dates";
import { RangeCalendar } from "./RangeCalendar";
import "./TestbedFilters.css";

const DOMAINS = Object.keys(DOMAIN_LABEL) as Domain[];
const LATENCIES: (number | null)[] = [null, 10, 20, 30, 50];
const WHENS: Exclude<When, "custom">[] = ["this week", "next 2 weeks", "next month"];

/* Filters as one plain sentence ("I need robotics and 5G under 30 ms next
   2 weeks"). Each chip opens a menu: the capabilities (several at once),
   the longest delay allowed, and when (a preset or dates picked on a
   calendar). Capabilities and delay filter the labs; the time is chosen
   but not yet filtered (no availability in the catalogue). */
export function TestbedFilters() {
  const activeDomains = useDemoStore((s) => s.activeDomains);
  const toggleDomain = useDemoStore((s) => s.toggleDomain);
  const setDomains = useDemoStore((s) => s.setDomains);
  const maxLatency = useDemoStore((s) => s.maxLatency);
  const setMaxLatency = useDemoStore((s) => s.setMaxLatency);
  const when = useDemoStore((s) => s.when);
  const whenRange = useDemoStore((s) => s.whenRange);

  const needs = activeDomains.length ? activeDomains.map((d) => DOMAIN_WORD[d]).join(" and ") : "any capability";

  return (
    <div className="filters">
      <div className="sentence">
        <span>I need</span>
        <Menu label={needs} on={activeDomains.length > 0} title="Capabilities">
          {(close) => (
            <>
              <Item checked={activeDomains.length === 0} onSelect={() => { setDomains([]); close(); }}>
                Any capability
              </Item>
              <hr className="menu__sep" />
              {DOMAINS.map((d) => (
                <Item key={d} multi checked={activeDomains.includes(d)} onSelect={() => toggleDomain(d)}>
                  {DOMAIN_LABEL[d]}
                </Item>
              ))}
            </>
          )}
        </Menu>
        <span>{maxLatency === null ? "with" : "within"}</span>
        <Menu label={maxLatency === null ? "any delay" : `${maxLatency} ms`} on={maxLatency !== null} title="Longest delay">
          {(close) =>
            LATENCIES.map((ms) => (
              <Item key={String(ms)} checked={maxLatency === ms} onSelect={() => { setMaxLatency(ms); close(); }}>
                {ms === null ? "Any delay" : `Within ${ms} ms`}
              </Item>
            ))
          }
        </Menu>
        {/* "When" always starts the second line: the layout does not jump
            as the other chips' labels change length */}
        <span className="sentence__break" aria-hidden="true" />
        <Menu label={when === "custom" && whenRange ? rangeLabel(whenRange) : when} on title="When">
          {(close) => <WhenMenu close={close} />}
        </Menu>
      </div>
    </div>
  );
}

/* "When": the presets, then "Pick dates", which turns the menu into a
   calendar; Apply keeps the dates, Cancel goes back to the presets. */
function WhenMenu({ close }: { close: () => void }) {
  const when = useDemoStore((s) => s.when);
  const whenRange = useDemoStore((s) => s.whenRange);
  const setWhen = useDemoStore((s) => s.setWhen);
  const setWhenRange = useDemoStore((s) => s.setWhenRange);
  const [picking, setPicking] = useState(false);

  if (picking) {
    return (
      <RangeCalendar
        value={whenRange}
        onCancel={() => setPicking(false)}
        onApply={(range) => {
          setWhenRange(range);
          close();
        }}
      />
    );
  }
  return (
    <>
      {WHENS.map((w) => (
        <Item key={w} checked={when === w} onSelect={() => { setWhen(w); close(); }}>
          {w[0].toUpperCase() + w.slice(1)}
        </Item>
      ))}
      <hr className="menu__sep" />
      <button
        type="button"
        className={`menu__item menu__item--dates${when === "custom" ? " menu__item--on" : ""}`}
        aria-checked={when === "custom"}
        role="menuitemradio"
        onClick={() => setPicking(true)}
      >
        <span className="menu__dates">
          <Icon name="calendar" size={16} />
          {when === "custom" && whenRange ? rangeLabel(whenRange) : "Pick dates"}
        </span>
        <Icon name="caretRight" size={14} />
      </button>
    </>
  );
}

/* A chip in the sentence that opens a small menu below it. Closes on a
   choice (single choice), on Escape, or on a click outside. */
function Menu({ label, on, title, children }: { label: string; on: boolean; title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector<HTMLButtonElement>(".choice-chip")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // First option gets focus, for the keyboard
    root.current?.querySelector<HTMLButtonElement>(".menu__item")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span className="menu-anchor" ref={root}>
      <button
        type="button"
        className={`choice-chip${on ? " choice-chip--on" : ""}${open ? " choice-chip--open" : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        {label} <Icon name="caretDown" size={16} />
      </button>
      {open && (
        <span className="menu" id={id} role="group" aria-label={title}>
          <span className="menu__title">{title}</span>
          {children(() => setOpen(false))}
        </span>
      )}
    </span>
  );
}

function Item({ checked, multi, onSelect, children }: { checked: boolean; multi?: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`menu__item${checked ? " menu__item--on" : ""}`}
      role={multi ? "menuitemcheckbox" : "menuitemradio"}
      aria-checked={checked}
      onClick={onSelect}
    >
      <span>{children}</span>
      <span className={`menu__mark${multi ? " menu__mark--box" : ""}`} aria-hidden="true">
        {checked && <Icon name="check" size={14} />}
      </span>
    </button>
  );
}
