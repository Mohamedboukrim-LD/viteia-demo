import type { Testbed } from "../api/client";
import { DOMAIN_SHORT, countryName, headline, photoOf } from "../data/look";
import { Icon } from "./icons";
import "./TestbedList.css";

type Props = {
  testbeds: Testbed[];
  highlightedId?: string | null;
  onSelect?: (testbed: Testbed) => void;
};

/* The other matching labs, as the design's photo strip: photo, place, name
   and the lab's big number. Choosing one opens its photo card. */
export function TestbedList({ testbeds, highlightedId, onSelect }: Props) {
  return (
    <ul className="strip" aria-label="Testbeds">
      {testbeds.map((t) => {
        const photo = photoOf(t.id);
        const big = headline(t);
        const online = t.status === "online";
        return (
          <li key={t.id}>
            <button
              type="button"
              className="strip__item"
              aria-pressed={t.id === highlightedId}
              onClick={() => onSelect?.(t)}
            >
              {photo ? (
                <img className="strip__photo" src={photo} alt="" />
              ) : (
                <span className="strip__photo strip__photo--none">
                  <Icon name={t.domains.includes("hpc") ? "chip" : t.domains.includes("iot") ? "wifi" : "globe"} size={24} />
                </span>
              )}
              <span className="strip__text">
                <span className="strip__place">
                  {t.location.city}, {countryName(t.location.country)}
                </span>
                <span className="strip__name">{t.name}</span>
                <span className="strip__foot">
                  {big ? (
                    <span className="strip__big">
                      {big.value}
                      <small>{big.unit}</small>
                    </span>
                  ) : (
                    <span className="strip__domains">{t.domains.map((d) => DOMAIN_SHORT[d]).join(" · ")}</span>
                  )}
                  {!online && (
                    <span className="status status--warn">{t.status === "maintenance" ? "Maintenance" : "Offline"}</span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
