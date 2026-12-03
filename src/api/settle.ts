import { api, type Experiment, type StatusChange } from "./client";
import { tracked } from "./log";

type ExperimentStatus = Experiment["status"];

/* Start and stop answer 202 with the experiment `starting` or `stopping`.
   The final status (`running`, `stopped` or `failed`) only arrives as a
   status change: the one whose previousStatus is the transitional status. */
export function applySettled(experiment: Experiment, changes: StatusChange[]): Experiment {
  const from = experiment.status;
  const change = changes.find((c) => c.resourceId === experiment.id && c.previousStatus === from);
  if (!change) return experiment;
  const status = change.status as ExperimentStatus;
  return {
    ...experiment,
    status,
    stoppedAt: status === "stopped" ? change.occurredAt : experiment.stoppedAt,
    telemetryStream: status === "running" ? `/experiments/${experiment.id}/telemetry` : experiment.telemetryStream,
  };
}

/* Reads the status changes of the experiment once (batch form) and applies
   the one that ends its transitional status. The demo reads a single batch;
   a real client keeps the stream open or reads again from `after`. */
export async function settle(experiment: Experiment): Promise<Experiment> {
  const path = `/status-changes?resource=${experiment.id}`;
  const list = await tracked({ method: "GET", path }, 200, () =>
    api.listStatusChanges({ resource: [experiment.id] }),
  );
  return applySettled(experiment, list.items);
}
