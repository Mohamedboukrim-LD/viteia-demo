import { useState } from "react";
import { explain } from "../api/explain";
import type { ApiCall } from "../api/log";
import { useApiLog } from "../api/log";
import { Icon } from "./icons";
import "./ApiPanel.css";

function pretty(value: unknown) {
  return JSON.stringify(value, null, 2);
}

/* One call: method, path, then the status and what it did, in plain words */
function Line({ call }: { call: ApiCall }) {
  const what = explain(call.method, call.path);
  return (
    <p className="api__line">
      <span className={`api__method api__method--${call.method.toLowerCase()}`}>{call.method}</span>
      <code className="api__path">/v1{call.path}</code>
      <Icon name="arrowRight" size={14} className="api__arrow" />
      <span className="api__what">
        {call.response && <span className="api__status">{call.response.status}</span>}
        {call.error && <span className="api__status api__status--error">error</span>}
        {call.pending && <span className="api__status">…</span>}
        {what && <span> · {what}</span>}
      </span>
    </p>
  );
}

/* "Behind the portal": every action of the portal is an API call. Drawn as
   the design's annotation drawer; the last call keeps its request and
   response, as in the prototype. */
export function ApiPanel() {
  const calls = useApiLog((s) => s.calls);
  const last = calls[calls.length - 1];
  const previous = calls.slice(0, -1);
  const [open, setOpen] = useState(true);

  return (
    <section className={`api${open ? "" : " api--collapsed"}`} aria-label="API calls" aria-live="polite">
      <button
        type="button"
        className="api__title"
        aria-expanded={open}
        aria-controls="api-body"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="api__tag">&lt;/&gt;</span> Behind the portal
        <Icon name="caretDown" size={16} className="api__caret" />
      </button>
      {open && (
        <div id="api-body" className="api__body-wrap">
          {!last ? (
            <p className="api__empty">Every action in the portal is an API call. It will appear here.</p>
          ) : (
            <>
              {previous.length > 0 && (
                <div className="api__history">
                  {previous.map((c) => (
                    <Line key={c.id} call={c} />
                  ))}
                </div>
              )}
              <Line call={last} />
              {last.request !== undefined && (
                <pre className={`api__body${last.response ? " api__body--collapsed" : ""}`}>
                  <span className="api__label">Request</span>
                  {pretty(last.request)}
                </pre>
              )}
              {last.pending && <p className="api__pending">Waiting for the federation…</p>}
              {last.error && <p className="api__pending">{last.error}</p>}
              {last.response && (
                <pre className="api__body api__body--response">
                  <span className="api__label">Response {last.response.status}</span>
                  {pretty(last.response.body)}
                </pre>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
