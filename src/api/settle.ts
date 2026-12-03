import { api, type Experiment, type StatusChange } from "./client";
import { tracked } from "./log";

type ExperimentStatus = Experiment["status"];

const TRANSITIONAL: ExperimentStatus[] = ["starting", "stopping"];

/* Start and stop answer 202 with the experiment `starting` or `stopping`.
   The final status (`running`, `stopped` or `failed`) only arrives as a
   status change: the one whose previousStatus is the transitional status. */
export function applySettled(experiment: Experiment, changes: StatusChange[]): Experiment {
  const from = experiment.status;
  if (!TRANSITIONAL.includes(from)) return experiment;
  const mine = changes.filter((c) => c.resourceId === experiment.id);
  // Start is accepted again from `paused`, so the history can hold an earlier
  // `starting` that has already ended: only a change after the latest entry
  // into the transitional status ends this one.
  const entered = mine.findLastIndex((c) => c.status === from);
  const change = mine.slice(entered + 1).find((c) => c.previousStatus === from);
  if (!change) return experiment;
  const status = change.status as ExperimentStatus;
  return {
    ...experiment,
    status,
    stoppedAt: status === "stopped" ? change.occurredAt : experiment.stoppedAt,
    // The stream exists only while the experiment runs.
    telemetryStream: status === "running" ? `/experiments/${experiment.id}/telemetry` : null,
  };
}

type SettleOptions = {
  // Reads before giving up, and the wait between two reads.
  attempts?: number;
  delayMs?: number;
  // The scene went away (reset, new scene): stop reading, log nothing more.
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
export async function settle(experiment: Experiment, options: SettleOptions = {}): Promise<Experiment> {
  const { attempts = 10, delayMs = 1000, isCancelled = () => false, wait = sleep } = options;
  const seen: StatusChange[] = [];
  let after: string | undefined;
  let full = false;
  for (let read = 0; read < attempts; read++) {
    if (read > 0 && !full) await wait(delayMs);
    if (isCancelled()) return experiment;
    const query = { resource: [experiment.id], limit: PAGE, ...(after ? { after } : {}) };
    const path = `/status-changes?resource=${experiment.id}&limit=${PAGE}${after ? `&after=${after}` : ""}`;
    const list = await tracked({ method: "GET", path }, 200, () => api.listStatusChanges(query));
    seen.push(...list.items);
    after = list.items.at(-1)?.id ?? after;
    full = list.items.length === PAGE;
    const settled = applySettled(experiment, seen);
    if (settled !== experiment) return settled;
  }
  throw new Error(`Experiment ${experiment.id} is still ${experiment.status}: no status change ended it after ${attempts} reads.`);
}
