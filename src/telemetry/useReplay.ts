import { useEffect, useMemo, useRef, useState } from "react";
import type { TelemetryEvent, TelemetrySample } from "../api/client";

/* Replays a telemetry batch in real time: `t` seconds after the replay
   starts, the sample with that `t` is "received". While `running` is false the
   clock stops, so a stopped experiment freezes on its last sample. A new
   `run` number starts the clock again, from `from` seconds (0: the start;
   a scenario's start for "Run from here"). New samples in the middle of a
   run (the reaction to an injected event) keep the clock where it is. */

export type ReplayEvent = TelemetryEvent & { t: number; testbedId: string };

export type ReplayState = {
  t: number;
  latest: Record<string, TelemetrySample | undefined>;
  events: ReplayEvent[];
  alarm: ReplayEvent | null;
  /* The robot-stopped event that still holds the robot: the robot has not
     moved since. Null while it moves. */
  safetyStop: ReplayEvent | null;
  finished: boolean;
};

/* Elapsed seconds that survive pauses: `stop` keeps what has run so far,
   `start` goes on from there, `reset` goes back to a given time (0 or a
   scenario's start). */
export function stopwatch(now: () => number) {
  let startedAt: number | null = null;
  let before = 0;
  return {
    start() {
      startedAt ??= now();
    },
    stop() {
      if (startedAt === null) return;
      before += (now() - startedAt) / 1000;
      startedAt = null;
    },
    reset(from = 0) {
      startedAt = null;
      before = from;
    },
    elapsed() {
      return before + (startedAt === null ? 0 : (now() - startedAt) / 1000);
    },
  };
}

export function useReplay(samples: TelemetrySample[] | null, running: boolean, tickMs = 100, run = 0, from = 0): ReplayState {
  // The time belongs to a run: a new run reads its start until its clock ticks
  const [clock, setClock] = useState({ run, t: from });
  const t = clock.run === run ? clock.t : from;
  const [watch] = useState(() => stopwatch(() => performance.now()));
  const clockRun = useRef(run);

  useEffect(() => {
    if (!samples) return;
    if (clockRun.current !== run) {
      clockRun.current = run;
      watch.reset(from);
    }
    if (!running) return;
    watch.start();
    const id = window.setInterval(() => setClock({ run, t: watch.elapsed() }), tickMs);
    // Paused, new samples or a new run: what has run so far is kept
    return () => {
      window.clearInterval(id);
      watch.stop();
    };
    // `from` is read when the run changes, with it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples, running, tickMs, run, watch]);

  return useMemo(() => aggregate(samples, t), [samples, t]);
}

/* What has been received at time t, and what it means. Pure, so it is tested. */
export function aggregate(samples: TelemetrySample[] | null, t: number): ReplayState {
  const received = (samples ?? []).filter((s) => s.t <= t);
  const latest: ReplayState["latest"] = {};
  const events: ReplayEvent[] = [];
  let safetyStop: ReplayEvent | null = null;
  for (const s of received) {
    latest[s.testbedId] = s;
    // A sample where the robot moves ends the stop before it
    if ((s.metrics.robotSpeedMs ?? 0) > 0) safetyStop = null;
    for (const e of s.events ?? []) {
      const event = { ...e, t: s.t, testbedId: s.testbedId };
      events.push(event);
      if (e.type === "robot-stopped") safetyStop = event;
    }
  }
  // An alarm stays active until a "-cleared" event follows it.
  let alarm: ReplayEvent | null = null;
  for (const e of events) {
    if (e.severity === "alarm") alarm = e;
    if (e.type.endsWith("-cleared")) alarm = null;
  }
  const last = samples?.length ? samples[samples.length - 1].t : 0;
  return { t, latest, events, alarm, safetyStop, finished: samples !== null && t >= last };
}
