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

const W = 640;
const H = 210;
const PAD = { l: 34, r: 12, t: 12, b: 26 };

/* The delay of each lab during the run, from the telemetry replayed in scene
   3, against the limit of the booking (Figma, direction C, "Validate"). */
export function DelayChart({ samples, series, targetMs, alarms }: Props) {
  const lines = series.map((s) =>
    samples
      .filter((x) => x.testbedId === s.id && typeof x.metrics.latencyMs === "number")
      .map((x) => ({ t: x.t, v: x.metrics.latencyMs as number })),
  );
  const all = lines.flat();
  if (all.length < 2) return null;

  const end = Math.max(...all.map((p) => p.t));
  const top = Math.ceil((Math.max(targetMs ?? 0, ...all.map((p) => p.v)) * 1.3) / 10) * 10;
  const x = (t: number) => PAD.l + (t / (end || 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
  const path = (pts: { t: number; v: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.t)},${y(p.v)}`).join("");
  const ticks = Array.from({ length: top / 10 + 1 }, (_, i) => i * 10);

  const first = lines[0];
  const at = (t: number) => {
    const p = [...first].reverse().find((q) => q.t <= t) ?? first[0];
    return p;
  };

  return (
    <svg className="delay-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Delay of each lab during the run, in milliseconds">
      {ticks.map((v) => (
        <g key={v}>
          <line className="delay-chart__grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
          <text className="delay-chart__tick" x={PAD.l - 8} y={y(v) + 3.5} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {[0, end / 2, end].map((t) => (
        <text key={t} className="delay-chart__tick" x={x(t)} y={H - 6} textAnchor={t === 0 ? "start" : t === end ? "end" : "middle"}>
          {clock(t)}
        </text>
      ))}

      {first.length > 1 && (
        <path
          className="delay-chart__area"
          d={`${path(first)}L${x(first[first.length - 1].t)},${y(0)}L${x(first[0].t)},${y(0)}Z`}
        />
      )}
      {lines.map((pts, i) => (
        <path key={series[i].id} className={`delay-chart__line delay-chart__line--${i === 0 ? "main" : "other"}`} d={path(pts)} />
      ))}
      {targetMs != null && <line className="delay-chart__target" x1={PAD.l} x2={W - PAD.r} y1={y(targetMs)} y2={y(targetMs)} />}

      {first.length > 0 &&
        alarms.map((t) => (
          <g key={t}>
            <line className="delay-chart__alarm" x1={x(t)} x2={x(t)} y1={PAD.t} y2={y(0)} />
            <circle className="delay-chart__mark" cx={x(t)} cy={y(at(t).v)} r={5} />
          </g>
        ))}
    </svg>
  );
}
