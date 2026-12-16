import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Domain } from "../api/client";
import { DOMAIN_LABEL } from "../data/look";
import { useDemoStore, type When, type WhenRange } from "../store/demoStore";
import { Icon, type IconName } from "./icons";
import { rangeLabel } from "../data/dates";
import { RangeCalendar } from "./RangeCalendar";
import "./TestbedFilters.css";

const DOMAINS = Object.keys(DOMAIN_LABEL) as Domain[];
const LATENCIES: (number | null)[] = [null, 10, 20, 30, 50];
const WHENS: Exclude<When, "custom" | "anytime">[] = ["this week", "next 2 weeks", "next month"];

/* Filters as one search bar, in segments (as on Airbnb): what is needed,
   the longest delay allowed, and when. Each segment shows its name over its
   value and opens a menu: the capabilities (several at once: labs that offer
   at least one of them), the delay, and when (a preset or dates picked on a
   calendar). Filters apply at once, so there is no search button. A segment
   that is set has a small x to clear it. The time is chosen but not yet
   filtered (no availability in the catalogue). */
export function TestbedFilters() {
  const activeDomains = useDemoStore((s) => s.activeDomains);
  const toggleDomain = useDemoStore((s) => s.toggleDomain);
  const setDomains = useDemoStore((s) => s.setDomains);
  const maxLatency = useDemoStore((s) => s.maxLatency);
  const setMaxLatency = useDemoStore((s) => s.setMaxLatency);
  const when = useDemoStore((s) => s.when);
  const whenRange = useDemoStore((s) => s.whenRange);
  const setWhen = useDemoStore((s) => s.setWhen);
  const setWhenRange = useDemoStore((s) => s.setWhenRange);

  return (
    <div className="searchbar" role="group" aria-label="Filters">
      <Menu
        label="Capability"
        icon="cube"
        value={capabilityValue(activeDomains)}
        set={activeDomains.length > 0}
        onClear={() => setDomains([])}
        title="Capabilities"
        wide
      >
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
      <DelaySegment value={maxLatency} onChange={setMaxLatency} />
      <WhenSegment when={when} range={whenRange} onWhen={setWhen} onRange={setWhenRange} />
    </div>
  );
}

/* "Any capability", "Digital twin", "Digital twin or Robotics",
   "Digital twin or 2 more": short enough for one segment */
function capabilityValue(domains: Domain[]): string {
  if (domains.length === 0) return "Any capability";
  if (domains.length === 1) return DOMAIN_LABEL[domains[0]];
  if (domains.length === 2) return `${DOMAIN_LABEL[domains[0]]} or ${DOMAIN_LABEL[domains[1]]}`;
  return `${DOMAIN_LABEL[domains[0]]} or ${domains.length - 1} more`;
}

/* The Delay segment: the longest delay allowed. Shared by Discover and the
   new-project form, which presets it for Discover. */
export function DelaySegment({ value, onChange }: { value: number | null; onChange: (ms: number | null) => void }) {
  return (
    <Menu
      label="Delay"
      icon="timer"
      value={value === null ? "Any delay" : `${value} ms or less`}
      set={value !== null}
      onClear={() => onChange(null)}
      title="Longest delay"
    >
      {(close) =>
        LATENCIES.map((ms) => (
          <Item key={String(ms)} checked={value === ms} onSelect={() => { onChange(ms); close(); }}>
            {ms === null ? "Any delay" : `${ms} ms or less`}
          </Item>
        ))
      }
    </Menu>
  );
}

type WhenProps = { when: When; range: WhenRange | null; onWhen: (when: When) => void; onRange: (range: WhenRange) => void };

/* The When segment: anytime, a preset, or dates picked on a calendar.
   Shared like the Delay segment. */
export function WhenSegment({ when, range, onWhen, onRange }: WhenProps) {
  return (
    <Menu
      label="When"
      icon="calendarDots"
      value={when === "custom" && range ? rangeLabel(range) : when[0].toUpperCase() + when.slice(1)}
      set={when !== "anytime"}
      onClear={() => onWhen("anytime")}
      title="When"
    >
      {(close) => <WhenMenu when={when} range={range} onWhen={onWhen} onRange={onRange} close={close} />}
    </Menu>
  );
}

/* "When": the presets, then "Pick dates", which turns the menu into a
   calendar; Apply keeps the dates, Cancel goes back to the presets. */
function WhenMenu({ when, range, onWhen, onRange, close }: WhenProps & { close: () => void }) {
  const [picking, setPicking] = useState(false);

  if (picking) {
    return (
      <RangeCalendar
        value={range}
        onCancel={() => setPicking(false)}
        onApply={(r) => {
          onRange(r);
          close();
        }}
      />
    );
  }
  return (
    <>
      <Item checked={when === "anytime"} onSelect={() => { onWhen("anytime"); close(); }}>
        Anytime
      </Item>
      <hr className="menu__sep" />
      {WHENS.map((w) => (
        <Item key={w} checked={when === w} onSelect={() => { onWhen(w); close(); }}>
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
          {when === "custom" && range ? rangeLabel(range) : "Pick dates"}
        </span>
        <Icon name="caretRight" size={14} />
      </button>
    </>
  );
}

/* A segment of the bar: its name over its value; opens a small menu below
   it. Closes on a choice (single choice), on Escape, or on a click outside. */
function Menu({
  label,
  icon,
  value,
  set,
  onClear,
  title,
  wide,
  children,
}: {
  label: string;
  icon: IconName;
  value: string;
  set: boolean;
  onClear?: () => void;
  title: string;
  wide?: boolean;
  children: (close: () => void) => ReactNode;
}) {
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
        root.current?.querySelector<HTMLButtonElement>(".seg")?.focus();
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

  const clearable = set && onClear !== undefined;

  return (
    <span className={`menu-anchor${wide ? " menu-anchor--wide" : ""}${open ? " menu-anchor--open" : ""}`} ref={root}>
      <button
        type="button"
        className={`seg${set ? " seg--set" : ""}${clearable ? " seg--clearable" : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="seg__icon">
          <Icon name={icon} size={18} />
        </span>
        <span className="seg__text">
          <span className="seg__label">{label}</span>
          <span className="seg__value">{value}</span>
        </span>
      </button>
      {clearable && (
        <button type="button" className="seg__clear" aria-label={`Clear ${label.toLowerCase()}`} onClick={onClear}>
          <Icon name="x" size={12} />
        </button>
      )}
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
