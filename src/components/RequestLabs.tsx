import type { Testbed } from "../api/client";
import { countryName, photoOf } from "../data/look";
import { PLAN_LAB_IDS } from "../data/proposal";
import { Icon } from "./icons";
import "./RequestLabs.css";

type Props = {
  labs: Testbed[];
  /** Before the request is sent: labs can be taken out, or more added in Discover */
  editable: boolean;
  /** Once the assistant has answered: each lab says whether it is in the plan */
  answered: boolean;
  onRemove: (id: string) => void;
  onAdd: () => void;
};

/* The labs picked in Discover ("Add to your request"), shown where the
   request is written, so the two screens say the same thing. Before the
   request is sent they can be changed; after the answer each one says if it
   is in the plan or not needed for this test. */
export function RequestLabs({ labs, editable, answered, onRemove, onAdd }: Props) {
  return (
    <section className="rlabs" aria-label="Labs in your request">
      <p className="rlabs__label">Labs in your request</p>
      <ul className="rlabs__list">
        {labs.map((t) => {
          const photo = photoOf(t.id);
          const inPlan = PLAN_LAB_IDS.includes(t.id);
          return (
            <li key={t.id} className={`rlab${answered ? (inPlan ? " rlab--in" : " rlab--out") : ""}`}>
              <span className="rlab__photo">{photo ? <img src={photo} alt="" /> : <Icon name="globe" size={14} />}</span>
              <span className="rlab__text">
                <strong>{t.name}</strong>
                <small>
                  {answered ? (
                    inPlan ? (
                      <>
                        <Icon name="check" size={12} /> In your plan
                      </>
                    ) : (
                      "Not needed for this test"
                    )
                  ) : (
                    countryName(t.location.country)
                  )}
                </small>
              </span>
              {editable && (
                <button type="button" className="rlab__x" aria-label={`Remove ${t.name} from your request`} onClick={() => onRemove(t.id)}>
                  <Icon name="x" size={14} />
                </button>
              )}
            </li>
          );
        })}
        {editable && (
          <li>
            <button type="button" className="rlabs__add" onClick={onAdd}>
              <Icon name="plus" size={14} /> Add or change labs
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
