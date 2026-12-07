import type { Domain } from "../api/client";
import { DOMAIN_LABEL, DOMAIN_WORD } from "../data/look";
import { useDemoStore } from "../store/demoStore";
import { Icon } from "./icons";
import "./TestbedFilters.css";

const DOMAINS = Object.keys(DOMAIN_LABEL) as Domain[];

/* Filters as in the design: a plain sentence ("I need robotics and 5G under
   30 ms next 2 weeks") above the row of capability chips. The chips are the
   filters of the prototype (GET /testbeds is filtered in the portal); the
   sentence repeats them. Latency and dates are drawn, without a function. */
export function TestbedFilters() {
  const activeDomains = useDemoStore((s) => s.activeDomains);
  const toggleDomain = useDemoStore((s) => s.toggleDomain);
  const setDomains = useDemoStore((s) => s.setDomains);

  const words = activeDomains.length ? activeDomains.map((d) => DOMAIN_WORD[d]) : ["any capability"];

  return (
    <div className="filters">
      <p className="sentence" aria-hidden="true">
        I need
        {words.map((w, i) => (
          <span key={w} className="sentence__part">
            {i > 0 && <span>and</span>}
            <span className={`choice-chip${activeDomains.length ? " choice-chip--on" : ""}`}>
              {w} <Icon name="caretDown" size={16} />
            </span>
          </span>
        ))}
        <span>under</span>
        <span className="choice-chip choice-chip--on">
          30 ms <Icon name="caretDown" size={16} />
        </span>
        <span className="choice-chip choice-chip--on">
          next 2 weeks <Icon name="caretDown" size={16} />
        </span>
      </p>

      <div className="caps" role="group" aria-label="What do you need to test?">
        {DOMAINS.map((d) => {
          const on = activeDomains.includes(d);
          return (
            <button key={d} type="button" className="cap" aria-pressed={on} onClick={() => toggleDomain(d)}>
              {on && <Icon name="check" size={14} />}
              {DOMAIN_LABEL[d]}
            </button>
          );
        })}
        {activeDomains.length > 0 && (
          <button type="button" className="cap cap--clear" onClick={() => setDomains([])}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
