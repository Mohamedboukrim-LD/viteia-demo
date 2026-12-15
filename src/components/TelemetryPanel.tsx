import type { TelemetrySample } from "../api/client";
import { clock } from "../data/look";
import { PROPOSAL, TWIN_TESTBED_ID } from "../data/proposal";
import { averageSoFar } from "../data/site";
import type { ReplayState } from "../telemetry/useReplay";
import type { useMovable } from "../scenes/useMovable";
import { Icon, type IconName } from "./icons";
import "./TelemetryPanel.css";

type Props = {
  replay: ReplayState;
  samples: TelemetrySample[] | null;
  injected: { t: number; message: string }[];
  testbedNames: string[];
  running: boolean;
  // The scenario plays, is paused, or has ended
  live: "live" | "paused" | "ended";
  // The header is the handle (useMovable): drag it, arrow keys nudge it, a
  // double click docks the panel back on the right
  handle: ReturnType<typeof useMovable>["handle"];
  onClose: () => void;
};

type Kind = "start" | "alarm" | "info" | "obstacle";

const EVENT_ICON: Record<Kind, IconName> = { start: "play", alarm: "warning", info: "robot", obstacle: "cone" };

type Tone = "ok" | "warn" | "quiet";

function Metric({ label, status, tone, value, unit, title }: {
  label: string;
  status: string;
  tone: Tone;
  value: string | number | undefined;
  unit: string;
  title?: string;
}) {
  return (
    <div className="metric" title={title}>
      <dt className="metric__label">{label}</dt>
      <dd className={`metric__status metric__status--${tone}`}>{value === undefined ? "Waiting for data" : status}</dd>
      <dd className="metric__value">
        {value ?? "—"}
        {value !== undefined && <small> {unit}</small>}
      </dd>
    </div>
  );
}

const zoneName = (id: string) => `zone ${id.split("-").pop()}`;

/* The telemetry as the Figma's floating panel ("Test"): "What's happening
   now" tells the latest events in sentences, newest first; "How it's going" says
   for each figure whether it is fine, against the QoS of the booking. The
   connection and the VR view are judged on the average so far, as the
   results are; the last reading is in the tooltip. */
export function TelemetryPanel({ replay, samples, injected, testbedNames, running, live, handle, onClose }: Props) {
  // Everything so far, newest first; the list scrolls when it grows
  const feed = [
    { t: 0, message: `The test started on ${testbedNames.join(" and ")}.`, kind: "start" as Kind, key: "start" },
    ...replay.events.map((e) => ({
      t: e.t,
      message: e.message,
      kind: (e.severity === "info" ? "info" : "alarm") as Kind,
      key: `d-${e.t}-${e.type}`,
    })),
    ...injected.map((e, i) => ({ t: e.t, message: e.message, kind: "obstacle" as Kind, key: `i-${i}` })),
  ]
    // Newest first; events of one sample in reverse, so its last one is on top
    .map((e, order) => ({ ...e, order }))
    .sort((a, b) => b.t - a.t || b.order - a.order);

  const robot = replay.latest[TWIN_TESTBED_ID]?.metrics;
  const xr = Object.values(replay.latest).find((s) => s?.metrics.frameRate !== undefined);
  const maxLatency = PROPOSAL.qos?.maxLatencyMs;
  const minFrameRate = PROPOSAL.qos?.minFrameRate;

  const latencyAvg = averageSoFar(samples, TWIN_TESTBED_ID, "latencyMs", replay.t);
  const latency = latencyAvg === undefined ? undefined : Math.round(latencyAvg);
  const latencyOk = latency === undefined || maxLatency == null || latency <= maxLatency;

  const fpsAvg = xr ? averageSoFar(samples, xr.testbedId, "frameRate", replay.t) : undefined;
  const fps = fpsAvg === undefined ? undefined : Math.round(fpsAvg);
  const fpsOk = fps === undefined || minFrameRate == null || fps >= minFrameRate;

  // The headsets following the twin, against the ones booked: shown in the
  // VR view's label, and its verdict if one drops out
  const headsets = typeof xr?.metrics.headsetsConnected === "number" ? xr.metrics.headsetsConnected : undefined;
  const headsetsBooked = PROPOSAL.resources
    .filter((r) => r.capabilityId === "cap-xr-headset")
    .reduce((n, r) => n + (r.quantity ?? 1), 0);
  const headsetsOk = headsets === undefined || headsets >= headsetsBooked;

  const speed = running ? robot?.robotSpeedMs : robot ? 0 : undefined;
  // A safety stop holds the robot with an alarm (a person in a zone) or
  // without one (an obstacle on its route), until it moves again
  const speedStatus: [string, Tone] =
    speed && speed > 0
      ? ["Normal", "ok"]
      : replay.alarm || replay.safetyStop
        ? ["Stopped for safety", "warn"]
        : ["Stopped", "quiet"];

  const alarmZone = replay.alarm?.zoneId;

  return (
    <section className="telemetry" aria-label="Live data">
      {replay.alarm && (
        <p role="alert" className="sr-only">
          {replay.alarm.message}
        </p>
      )}
      <header
        className="telemetry__head"
        tabIndex={0}
        aria-label="Live data panel: drag, or use the arrow keys, to move it. Double click to dock it on the right."
        {...handle}
      >
        <Icon name="grip" size={16} className="telemetry__grip" />
        <h2 className="telemetry__heading">Live data</h2>
        {live !== "ended" && (
          <span className={`live-tag live-tag--${live}`}>{live === "live" ? "Live" : "Paused"}</span>
        )}
        <button type="button" className="close-btn" aria-label="Close live data" onClick={onClose}>
          <Icon name="x" size={16} />
        </button>
      </header>

      <div className="telemetry__body">
        <h3 className="telemetry__title">
          What’s happening
          <span className="telemetry__count">{feed.length}</span>
        </h3>
        <ol className="telemetry__feed" aria-live="polite">
          {feed.map((e, i) => (
            <li key={e.key} className={`telemetry__event telemetry__event--${e.kind}${i === 0 ? " telemetry__event--latest" : ""}`}>
              <span className="telemetry__pin" aria-hidden="true">
                <Icon name={EVENT_ICON[e.kind]} size={12} />
              </span>
              <p>{e.message}</p>
              <time className="telemetry__time">{clock(e.t)}</time>
            </li>
          ))}
        </ol>
      </div>

      <div className="telemetry__foot">
      <h3 className="telemetry__title">How it’s going</h3>
      <dl className="telemetry__metrics">
        <Metric
          label="Connection to robot"
          value={latency}
          unit="ms"
          status={`${latencyOk ? "Excellent" : "Over the limit"}${maxLatency != null ? ` · limit ${maxLatency} ms` : ""}`}
          tone={latencyOk ? "ok" : "warn"}
          title={robot?.latencyMs !== undefined ? `Average since the start. Last reading: ${robot.latencyMs} ms` : undefined}
        />
        <Metric
          label={headsets === undefined ? "VR view" : `VR view · ${headsets} headset${headsets === 1 ? "" : "s"}`}
          value={fps}
          unit="fps"
          status={
            !headsetsOk
              ? `${headsets} of ${headsetsBooked} headsets connected`
              : `${fpsOk ? "Smooth" : "Below target"}${minFrameRate != null ? ` · target ${minFrameRate} fps` : ""}`
          }
          tone={fpsOk && headsetsOk ? "ok" : "warn"}
          title={xr?.metrics.frameRate !== undefined ? `Average since the start. Last reading: ${xr.metrics.frameRate} fps` : undefined}
        />
        <Metric
          label="Robot speed"
          value={speed === undefined ? undefined : speed.toFixed(1)}
          unit="m/s"
          status={speedStatus[0]}
          tone={speedStatus[1]}
        />
        <Metric
          label="People on site"
          value={typeof robot?.workersOnSite === "number" ? robot.workersOnSite : undefined}
          unit=""
          status={alarmZone ? `One in ${zoneName(alarmZone)}` : "None in a work zone"}
          tone={alarmZone ? "warn" : "ok"}
        />
      </dl>
      </div>
    </section>
  );
}
