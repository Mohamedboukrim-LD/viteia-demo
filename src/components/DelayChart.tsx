import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { TelemetrySample } from "../api/client";
import { clock } from "../data/look";
import "./DelayChart.css";

type Props = {
  samples: TelemetrySample[];
  /* One line per lab; the first is drawn in cobalt with its area */
  series: { id: string; name: string }[];
  targetMs?: number;
  /* Times of the alarms, marked on the first line */
  alarms: number[];
};

type Point = { t: number; v: number };

/* Room for the axis labels around the plot, in pixels */
const PAD = { l: 44, r: 12, t: 28, b: 28 };

/* A time step that gives at most six labels on the time axis */
const STEPS = [5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600];
const stepFor = (end: number) => STEPS.find((s) => end / s <= 6) ?? 3600;

/* The value of a line at a time: its sample closest to that time */
const valueAt = (pts: Point[], t: number) =>
  pts.reduce<Point | undefined>((best, p) => (!best || Math.abs(p.t - t) < Math.abs(best.t - t) ? p : best), undefined);

/* The delay of each lab during the run, from the telemetry replayed in scene
   3, against the limit of the booking (Figma, direction C, "Validate").
   Drawn at the size of its box; hover, or focus and arrow keys, reads every
   lab at one moment of the run. */
export function DelayChart({ samples, series, targetMs, alarms }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 240 });
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.max(240, Math.round(width)), h: Math.max(160, Math.round(height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lines = series.map((s) =>
    samples
      .filter((x) => x.testbedId === s.id && typeof x.metrics.latencyMs === "number")
      .map((x) => ({ t: x.t, v: x.metrics.latencyMs as number })),
  );
  const all = lines.flat();
  if (all.length < 2) return null;

  const { w: W, h: H } = size;
  const times = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b);
  const end = times[times.length - 1] || 1;
  const top = Math.ceil((Math.max(targetMs ?? 0, ...all.map((p) => p.v)) * 1.3) / 10) * 10;
  const x = (t: number) => PAD.l + (t / end) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
  const path = (pts: Point[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.t)},${y(p.v)}`).join("");
  const yTicks = Array.from({ length: top / 10 + 1 }, (_, i) => i * 10);
  const step = stepFor(end);
  const xTicks = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step);

  const first = lines[0];
  /* Half the time between two samples: an alarm that close belongs to one */
  const half = times.length > 1 ? (times[1] - times[0]) / 2 : 1;

  /* Hover: the crosshair snaps to the closest sample in time */
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left - PAD.l) / (W - PAD.l - PAD.r)) * end;
    let i = 0;
    for (let k = 1; k < times.length; k++) if (Math.abs(times[k] - t) < Math.abs(times[i] - t)) i = k;
    setAt(i);
  };

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = times.length - 1;
    const next =
      e.key === "ArrowRight" ? Math.min(last, (at ?? -1) + 1)
      : e.key === "ArrowLeft" ? Math.max(0, (at ?? 1) - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : e.key === "Escape" ? null
      : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setAt(next);
  };

  const t = at == null ? null : times[at];
  const tx = t == null ? 0 : x(t);
  const alarm = t == null ? undefined : alarms.find((a) => Math.abs(a - t) <= half);
  /* The readout sits right of the crosshair, or left near the right edge */
  const flip = tx > W - 230;

  return (
    <div
      ref={box}
      className="delay-chart"
      tabIndex={0}
      role="group"
      aria-label="Delay of each lab during the run, in milliseconds. Use the arrow keys to read each moment."
      onKeyDown={keys}
      onFocus={() => setAt((i) => i ?? 0)}
      onBlur={() => setAt(null)}
    >
      <svg width={W} height={H} aria-hidden="true" onPointerMove={pick} onPointerLeave={() => setAt(null)}>
        {yTicks.map((v) => (
          <g key={v}>
            <line className="delay-chart__grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="delay-chart__tick" x={PAD.l - 10} y={y(v) + 3.5} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        <text className="delay-chart__unit" x={PAD.l - 10} y={PAD.t - 14} textAnchor="end">
          ms
        </text>
        {xTicks.map((v) => (
          <text
            key={v}
            className="delay-chart__tick"
            x={x(v)}
            y={H - 8}
            textAnchor={v === 0 ? "start" : x(v) > W - PAD.r - 20 ? "end" : "middle"}
          >
            {clock(v)}
          </text>
        ))}

        {first.length > 1 && (
          <path
            className="delay-chart__area"
            d={`${path(first)}L${x(first[first.length - 1].t)},${y(0)}L${x(first[0].t)},${y(0)}Z`}
          />
        )}
        {targetMs != null && (
          <line className="delay-chart__target" x1={PAD.l} x2={W - PAD.r} y1={y(targetMs)} y2={y(targetMs)} />
        )}
        {[...lines].reverse().map((pts, r) => {
          const i = lines.length - 1 - r;
          return (
            <path
              key={series[i].id}
              className={`delay-chart__line delay-chart__line--${i === 0 ? "main" : "other"}`}
              d={path(pts)}
            />
          );
        })}

        {/* The safety stop, named where it happened */}
        {first.length > 0 &&
          alarms.map((a) => {
            const p = valueAt(first, a);
            return (
              <g key={a}>
                <line className="delay-chart__alarm" x1={x(a)} x2={x(a)} y1={PAD.t - 6} y2={y(0)} />
                <text className="delay-chart__flag" x={x(a)} y={PAD.t - 12} textAnchor="middle">
                  Robot stopped
                </text>
                {p && <circle className="delay-chart__mark" cx={x(a)} cy={y(p.v)} r={5} />}
              </g>
            );
          })}

        {t != null && (
          <g className="delay-chart__hover">
            <line className="delay-chart__cross" x1={tx} x2={tx} y1={PAD.t} y2={y(0)} />
            {lines.map((pts, i) => {
              const p = valueAt(pts, t);
              return (
                p && (
                  <circle
                    key={series[i].id}
                    className={`delay-chart__dot delay-chart__dot--${i === 0 ? "main" : "other"}`}
                    cx={tx}
                    cy={y(p.v)}
                    r={4.5}
                  />
                )
              );
            })}
          </g>
        )}
        {/* Catches the pointer over the whole plot, not only on the lines */}
        <rect className="delay-chart__hit" x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={y(0) - PAD.t} />
      </svg>

      {t != null && (
        <div
          className="delay-chart__tip"
          role="status"
          style={{ left: flip ? tx - 12 : tx + 12, top: PAD.t, transform: flip ? "translateX(-100%)" : undefined }}
        >
          <span className="delay-chart__time">{clock(t)} into the run</span>
          {lines.map((pts, i) => {
            const p = valueAt(pts, t);
            if (!p) return null;
            const over = targetMs != null && p.v > targetMs;
            return (
              <span key={series[i].id} className="delay-chart__row">
                <span className={`delay-chart__key delay-chart__key--${i === 0 ? "main" : "other"}`} />
                <strong>{Number(p.v.toFixed(1))} ms</strong>
                <span>{series[i].name}</span>
                {over && <em>over target</em>}
              </span>
            );
          })}
          {targetMs != null && <span className="delay-chart__foot">Target: under {targetMs} ms</span>}
          {alarm != null && <span className="delay-chart__foot delay-chart__foot--alarm">Worker too close · robot stopped safely</span>}
        </div>
      )}
    </div>
  );
}
