import { useEffect, useMemo, useRef, useState } from "react";
import type { TelemetryEvent, TelemetrySample } from "../api/client";

/* Replays a telemetry batch in real time: `t` seconds after the replay
   starts, the sample with that `t` is "received". While `running` is false the
   clock stops, so a stopped experiment freezes on its last sample. A new
   `run` number starts the clock again, from `from` seconds (0: the start;
   a scenario's start for "Run from here"). */

export type ReplayEvent = TelemetryEvent & { t: number; testbedId: string };

export type ReplayState = {
  t: number;
  latest: Record<string, TelemetrySample | undefined>;
  events: ReplayEvent[];
  alarm: ReplayEvent | null;
  finished: boolean;
};

export function useReplay(samples: TelemetrySample[] | null, running: boolean, tickMs = 100, run = 0, from = 0): ReplayState {
  // The time belongs to a run: a new run reads its start until its clock ticks
  const [clock, setClock] = useState({ run, t: from });
  const t = clock.run === run ? clock.t : from;
  const startedAt = useRef<number | null>(null);
  const elapsedBeforePause = useRef(0);
  const clockRun = useRef(run);

  useEffect(() => {
    if (!samples) return;
    if (clockRun.current !== run) {
      clockRun.current = run;
      elapsedBeforePause.current = from;
      startedAt.current = null;
    }
    if (!running) {
      if (startedAt.current !== null) {
        elapsedBeforePause.current += (performance.now() - startedAt.current) / 1000;
        startedAt.current = null;
      }
      return;
    }
    startedAt.current = performance.now();
    const id = window.setInterval(() => {
      if (startedAt.current === null) return;
      setClock({ run, t: elapsedBeforePause.current + (performance.now() - startedAt.current) / 1000 });
    }, tickMs);
    return () => window.clearInterval(id);
    // `from` is read when the run changes, with it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples, running, tickMs, run]);

  return useMemo(() => aggregate(samples, t), [samples, t]);
}

/* What has been received at time t, and what it means. Pure, so it is tested. */
export function aggregate(samples: TelemetrySample[] | null, t: number): ReplayState {
  const received = (samples ?? []).filter((s) => s.t <= t);
  const latest: ReplayState["latest"] = {};
  const events: ReplayEvent[] = [];
  for (const s of received) {
    latest[s.testbedId] = s;
    for (const e of s.events ?? []) events.push({ ...e, t: s.t, testbedId: s.testbedId });
  }
  // An alarm stays active until a "-cleared" event follows it.
  let alarm: ReplayEvent | null = null;
  for (const e of events) {
    if (e.severity === "alarm") alarm = e;
    if (e.type.endsWith("-cleared")) alarm = null;
  }
  const last = samples?.length ? samples[samples.length - 1].t : 0;
  return { t, latest, events, alarm, finished: samples !== null && t >= last };
}
