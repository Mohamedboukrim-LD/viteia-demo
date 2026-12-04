import { api, type Experiment, type StatusChange } from "./client";
import { tracked } from "./log";

type ExperimentStatus = Experiment["status"];

const TRANSITIONAL: ExperimentStatus[] = ["starting", "stopping"];

export const isTransitional = (status: ExperimentStatus) => TRANSITIONAL.includes(status);

/* The experiment once its transitional status has ended, and the status
   change that ended it (its `detail` says why a start or stop failed).
   `change` is missing when nothing ended it: the status was not transitional,
   or the reading was cancelled. */
export type Settled = { experiment: Experiment; change?: StatusChange };

/* The status change that ends the current `starting` or `stopping`: the first
   one leaving it after the latest entry into it. Start is accepted again from
   `paused`, so the history can hold an earlier `starting` that has already
   ended. The 202 is sent once the entry is recorded, so until that entry has
   been read, nothing in the history can end this transition. */
function endingChange(experiment: Experiment, changes: StatusChange[]): StatusChange | undefined {
  const from = experiment.status;
  if (!isTransitional(from)) return undefined;
  const mine = changes.filter((c) => c.resourceId === experiment.id);
  const entered = mine.findLastIndex((c) => c.status === from);
  if (entered < 0) return undefined;
  return mine.slice(entered + 1).find((c) => c.previousStatus === from);
}

/* Start and stop answer 202 with the experiment `starting` or `stopping`.
   The final status (`running`, `stopped` or `failed`) only arrives as a
   status change. */
export function applySettled(experiment: Experiment, changes: StatusChange[]): Settled {
  const change = endingChange(experiment, changes);
  if (!change) return { experiment };
  const status = change.status as ExperimentStatus;
  return {
    change,
    experiment: {
      ...experiment,
      status,
      stoppedAt: status === "stopped" ? change.occurredAt : experiment.stoppedAt,
      // The stream exists only while the experiment runs.
      telemetryStream: status === "running" ? `/experiments/${experiment.id}/telemetry` : null,
    },
  };
}

/* What a scene shows when a start or stop ended in `failed`, or null. */
export function failureMessage({ experiment, change }: Settled): string | null {
  if (experiment.status !== "failed" || !change) return null;
  const what = change.previousStatus === "stopping" ? "stop" : "start";
  const why = change.detail ?? (change.testbedId ? `${change.testbedId} did not confirm its step.` : "a testbed did not confirm its step.");
  return `Experiment ${experiment.id} failed to ${what}: ${why}`;
}

type SettleOptions = {
  // Reads before giving up, and the wait between two reads.
  attempts?: number;
  delayMs?: number;
  // Stop reading, log nothing more (the demo was reset).
  isCancelled?: () => boolean;
  wait?: (ms: number) => Promise<void>;
};

const PAGE = 100;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/* Reads the status changes of the experiment (batch form) until one ends its
   transitional status. Each read continues from `after`, the last change
   already seen, so a long history is read page by page and nothing is read
   twice. Gives up after `attempts` reads; the experiment then keeps its
   transitional status and the caller shows the error. A full page is
   followed at once, a short one after `delayMs`. */
export async function settle(experiment: Experiment, options: SettleOptions = {}): Promise<Settled> {
  if (!isTransitional(experiment.status)) return { experiment };
  const { attempts = 10, delayMs = 1000, isCancelled = () => false, wait = sleep } = options;
  const seen: StatusChange[] = [];
  let after: string | undefined;
  let full = false;
  for (let read = 0; read < attempts; read++) {
    if (read > 0 && !full) await wait(delayMs);
    if (isCancelled()) return { experiment };
    const query = { resource: [experiment.id], limit: PAGE, ...(after ? { after } : {}) };
    const path = `/status-changes?resource=${experiment.id}&limit=${PAGE}${after ? `&after=${after}` : ""}`;
    const list = await tracked({ method: "GET", path }, 200, () => api.listStatusChanges(query));
    seen.push(...list.items);
    after = list.items.at(-1)?.id ?? after;
    full = list.items.length === PAGE;
    const settled = applySettled(experiment, seen);
    if (settled.change) return settled;
  }
  throw new Error(`Experiment ${experiment.id} is still ${experiment.status}: no status change ended it after ${attempts} reads.`);
}
