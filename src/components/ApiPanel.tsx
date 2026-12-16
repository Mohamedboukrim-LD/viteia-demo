import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { explain } from "../api/explain";
import type { ApiCall } from "../api/log";
import { useApiLog } from "../api/log";
import { DEV_MODE_PATHS, useApiWidget, type Pos } from "../store/apiWidget";
import { Icon } from "./icons";
import "./ApiPanel.css";

const LAUNCHER_ID = "api-launcher";

/* ---------------------------------------------------------------------------
   JSON, readable: one row per line with its number; keys, strings, numbers
   and literals each in their own colour. */
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function colour(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<span key={`p${at}`} className="json-p">{line.slice(last, at)}</span>);
    if (m[1] && m[2]) {
      out.push(
        <span key={at} className="json-key">{m[1]}</span>,
        <span key={`c${at}`} className="json-p">{m[2]}</span>,
      );
    } else if (m[1]) out.push(<span key={at} className="json-str">{m[1]}</span>);
    else if (m[3]) out.push(<span key={at} className="json-lit">{m[3]}</span>);
    else out.push(<span key={at} className="json-num">{m[4]}</span>);
    last = at + m[0].length;
  }
  if (last < line.length) out.push(<span key="end" className="json-p">{line.slice(last)}</span>);
  return out;
}

function Json({ value }: { value: unknown }) {
  const lines = (JSON.stringify(value, null, 2) ?? "null").split("\n");
  return (
    <pre className="json" style={{ ["--gutter" as string]: `${String(lines.length).length + 1}ch` }}>
      {lines.map((l, i) => {
        const text = l.trimStart();
        return (
          <span className="json__row" key={i}>
            <span className="json__n" aria-hidden="true">{i + 1}</span>
            <code style={{ ["--indent" as string]: l.length - text.length }}>{colour(text)}</code>
          </span>
        );
      })}
    </pre>
  );
}

/* ---------------------------------------------------------------------------
   The calls */
function tone(call: ApiCall) {
  if (call.pending) return "wait";
  if (call.error || (call.response && call.response.status >= 400)) return "bad";
  return "ok";
}

function Status({ call }: { call: ApiCall }) {
  const t = tone(call);
  return <span className={`api-status api-status--${t}`}>{t === "wait" ? "…" : call.error ? "Error" : call.response?.status}</span>;
}

function Row({ call, on, onPick }: { call: ApiCall; on: boolean; onPick: () => void }) {
  const what = explain(call.method, call.path);
  return (
    <li>
      <button type="button" className={`api-row${on ? " api-row--on" : ""}`} aria-pressed={on} onClick={onPick}>
        <span className={`api-method api-method--${call.method.toLowerCase()}`}>{call.method}</span>
        <span className="api-row__main">
          <code className="api-path">
            <span className="api-path__base">/v1</span>
            {call.path}
          </code>
          {what && <span className="api-row__what">{what[0].toUpperCase() + what.slice(1)}</span>}
        </span>
        <Status call={call} />
      </button>
    </li>
  );
}

/* The chosen call: its response or its request, ready to copy */
function Detail({ call }: { call: ApiCall }) {
  const hasRequest = call.request !== undefined;
  const [tab, setTab] = useState<"response" | "request">("response");
  const [copied, setCopied] = useState(false);
  const shown = tab === "request" && hasRequest ? "request" : "response";
  const value = shown === "request" ? call.request : call.response?.body;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard refused: nothing to do */
    }
  };

  return (
    <div className="api-detail">
      <div className="api-detail__head">
        <div className="api-tabs" role="tablist" aria-label="Body">
          <button type="button" role="tab" aria-selected={shown === "response"} className="api-tab" onClick={() => setTab("response")}>
            Response
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={shown === "request"}
            className="api-tab"
            disabled={!hasRequest}
            title={hasRequest ? undefined : "This call sends no body"}
            onClick={() => setTab("request")}
          >
            Request
          </button>
        </div>
        {value !== undefined && (
          <button type="button" className="api-copy" onClick={copy}>
            <Icon name={copied ? "check" : "copy"} size={14} />
            <span>{copied ? "Copied" : "Copy JSON"}</span>
          </button>
        )}
      </div>
      <div className="api-detail__body" role="tabpanel">
        {shown === "response" && call.pending && <p className="api-note">Waiting for the federation…</p>}
        {shown === "response" && call.error && <p className="api-note api-note--bad">{call.error}</p>}
        {value !== undefined && <Json value={value} />}
      </div>
    </div>
  );
}

function ApiLog() {
  const calls = useApiLog((s) => s.calls);
  // A picked call holds until the next call comes in; then the latest shows
  const [picked, setPicked] = useState<{ id: string; at: number } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const pickedId = picked?.at === calls.length ? picked.id : null;
  const call = calls.find((c) => c.id === pickedId) ?? calls[calls.length - 1];

  // A new call: bring it into view in the list
  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [calls.length]);

  if (!call) {
    return (
      <div className="api-empty">
        <Icon name="code" size={22} />
        <p>Every action in the portal is an API call. They will appear here as you go.</p>
      </div>
    );
  }
  return (
    <>
      <ol className="api-list" ref={list} aria-label="API calls">
        {calls.map((c) => (
          <Row key={c.id} call={c} on={c.id === call.id} onPick={() => setPicked({ id: c.id, at: calls.length })} />
        ))}
      </ol>
      <Detail key={call.id} call={call} />
    </>
  );
}

const MARGIN = 16;
/* Keep at least the title bar on screen */
function clamp(p: Pos, w: number): Pos {
  return {
    x: Math.min(Math.max(MARGIN - w + 120, p.x), window.innerWidth - 120),
    y: Math.min(Math.max(MARGIN, p.y), window.innerHeight - 48),
  };
}

/* Developer mode ("Behind the portal"), on steps 2 Book and 3 Test only: a
   round floating button in the bottom-right corner, its icon alone, with
   "Developer mode" on hover and the number of calls as a small badge. It
   opens a floating window in its place (the button steps aside while the
   window is open) showing every API call the portal makes. The window moves by its title bar (mouse, touch, or the arrow keys
   once the title bar has the focus), resizes from its corner, and stays where
   it was left from one step to the other. A toggles it, Escape closes it, a
   double click on the title bar puts it back in the corner. */
export function ApiWidget({ pathname }: { pathname: string }) {
  const { open: wanted, pos, toggle, close, moveTo } = useApiWidget();
  const here = DEV_MODE_PATHS.includes(pathname);
  const open = here && wanted;
  // The window stays on screen while it plays its closing motion
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  const count = useApiLog((s) => s.calls.length);
  const pending = useApiLog((s) => s.calls.some((c) => c.pending));
  const win = useRef<HTMLElement>(null);
  const [dragging, setDragging] = useState(false);

  // Opening: focus the title bar, so the keyboard can move or close it
  useEffect(() => {
    if (open) win.current?.querySelector<HTMLElement>(".apiw__bar")?.focus({ preventScroll: true });
  }, [open]);

  // The window stays on screen when the browser window shrinks
  useEffect(() => {
    if (!open || !pos) return;
    const onResize = () => {
      const r = win.current?.getBoundingClientRect();
      if (r) moveTo(clamp(pos, r.width));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open, pos, moveTo]);

  if (!here) return null;

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const r = win.current?.getBoundingClientRect();
    if (!r) return;
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const move = (ev: PointerEvent) => moveTo(clamp({ x: ev.clientX - dx, y: ev.clientY - dy }, r.width));
    const up = () => {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onBarKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 64 : 16;
    const by: Record<string, Pos> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const d = by[e.key];
    const r = win.current?.getBoundingClientRect();
    if (!d || !r) return;
    e.preventDefault();
    e.stopPropagation();
    moveTo(clamp({ x: r.left + d.x, y: r.top + d.y }, r.width));
  };

  const hide = () => {
    close();
    // Leave the focus nowhere in particular: Space belongs to the demo's
    // director (next step), and must not land on the button
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <>
      {!open && (
        <button
          id={LAUNCHER_ID}
          type="button"
          className="devfab"
          aria-label="Developer mode"
          aria-keyshortcuts="A"
          onClick={toggle}
          // Space is the director's "next step": it never opens developer mode
          onKeyDown={(e) => {
            if (e.key === " ") e.preventDefault();
          }}
          onKeyUp={(e) => {
            if (e.key === " ") e.preventDefault();
          }}
        >
          <Icon name="code" size={20} />
          {count > 0 && (
            <span className={`devfab__count${pending ? " devfab__count--live" : ""}`} aria-hidden="true">
              {count}
            </span>
          )}
          <span className="devfab__tip" aria-hidden="true">
            Developer mode
            <kbd>A</kbd>
          </span>
        </button>
      )}

      {shown && here && (
        <section
          ref={win}
          id="api-window"
          className={`apiw${dragging ? " apiw--dragging" : ""}${open ? "" : " apiw--out"}${pos ? " apiw--moved" : ""}`}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && !open) setShown(false);
          }}
          style={pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined}
          role="dialog"
          aria-label="Developer mode: API calls"
          onKeyDown={(e) => {
            if (e.key === "Escape") hide();
          }}
        >
          <header
            className="apiw__bar"
            tabIndex={0}
            aria-label="Move the window: drag, or use the arrow keys. Double-click to put it back."
            onPointerDown={onPointerDown}
            onKeyDown={onBarKey}
            onDoubleClick={() => moveTo(null)}
          >
            <Icon name="grip" size={16} className="apiw__grip" />
            <strong className="apiw__title">Developer mode</strong>
            <button type="button" className="close-btn" aria-label="Close" onClick={hide}>
              <Icon name="x" size={16} />
            </button>
          </header>
          <div className="apiw__body">
            <ApiLog />
          </div>
        </section>
      )}
    </>
  );
}
