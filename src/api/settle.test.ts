import { describe, expect, it } from "vitest";
import type { Experiment, StatusChange } from "./client";
import { applySettled } from "./settle";

const experiment = (status: Experiment["status"]): Experiment => ({
  id: "ex-1",
  bookingId: "bk-1",
  name: "Test",
  status,
  testbedIds: [],
  steps: [],
  createdAt: "2027-02-03T09:02:10Z",
  startedAt: "2027-02-03T09:03:00Z",
  stoppedAt: null,
  telemetryStream: null,
});

const change = (status: string, previousStatus: string, resourceId = "ex-1"): StatusChange => ({
  id: `sc-${status}`,
  kind: "experiment",
  resourceId,
  status,
  previousStatus,
  occurredAt: "2027-02-03T09:48:30Z",
});

const HISTORY = [
  change("starting", "created"),
  change("running", "starting"),
  change("stopping", "running"),
  change("stopped", "stopping"),
];

describe("applySettled", () => {
  it("takes the change that ends `starting`", () => {
    const running = applySettled(experiment("starting"), HISTORY);
    expect(running.status).toBe("running");
    expect(running.telemetryStream).toBe("/experiments/ex-1/telemetry");
  });

  it("takes the change that ends `stopping`", () => {
    const stopped = applySettled({ ...experiment("stopping"), telemetryStream: "/x" }, HISTORY);
    expect(stopped.status).toBe("stopped");
    expect(stopped.stoppedAt).toBe("2027-02-03T09:48:30Z");
  });

  it("reports `failed` when a testbed does not confirm", () => {
    expect(applySettled(experiment("starting"), [change("failed", "starting")]).status).toBe("failed");
  });

  it("keeps the transitional status until the change arrives, and ignores other resources", () => {
    expect(applySettled(experiment("stopping"), [change("stopped", "stopping", "ex-2")]).status).toBe("stopping");
  });
});
