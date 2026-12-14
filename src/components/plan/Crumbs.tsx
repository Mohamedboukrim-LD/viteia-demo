import { Icon, type IconName } from "../icons";
import "./Crumbs.css";

/* The breadcrumb of "Tell us about your test": where you are, and the way
   back. The last item is the current page. */
export type Crumb = { label: string; icon?: IconName; onClick?: () => void };

export function Crumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol className="scrumbs">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={c.label} className="scrumbs__item">
              {last ? (
                <span className="scrumbs__here" aria-current="page">
                  {c.icon && <Icon name={c.icon} size={15} />}
                  {c.label}
                </span>
              ) : c.onClick ? (
                <button type="button" className="scrumbs__link" onClick={c.onClick}>
                  {c.icon && <Icon name={c.icon} size={15} />}
                  {c.label}
                </button>
              ) : (
                <span className="scrumbs__link scrumbs__link--off">
                  {c.icon && <Icon name={c.icon} size={15} />}
                  {c.label}
                </span>
              )}
              {!last && (
                <span className="scrumbs__sep" aria-hidden="true">
                  <Icon name="caretRight" size={13} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
