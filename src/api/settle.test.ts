import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type Experiment, type StatusChange } from "./client";
import { applySettled, settle } from "./settle";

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
    expect(stopped.telemetryStream).toBeNull();
  });

  it("ignores a `starting` that ended in an earlier cycle", () => {
    const resumed = [
      change("starting", "created"),
      change("running", "starting"),
      change("paused", "running"),
      change("starting", "paused"),
    ];
    expect(applySettled(experiment("starting"), resumed).status).toBe("starting");
    expect(applySettled(experiment("starting"), [...resumed, change("failed", "starting")]).status).toBe("failed");
  });

  it("leaves a status that is not transitional alone", () => {
    expect(applySettled(experiment("running"), HISTORY).status).toBe("running");
  });

  it("reports `failed` when a testbed does not confirm", () => {
    expect(applySettled(experiment("starting"), [change("failed", "starting")]).status).toBe("failed");
  });

  it("keeps the transitional status until the change arrives, and ignores other resources", () => {
    expect(applySettled(experiment("stopping"), [change("stopped", "stopping", "ex-2")]).status).toBe("stopping");
  });
});

describe("settle", () => {
  afterEach(() => vi.restoreAllMocks());

  const noWait = () => Promise.resolve();
  const page = (...items: StatusChange[]) => Promise.resolve({ items });
  const withId = (c: StatusChange, id: string): StatusChange => ({ ...c, id });

  it("reads again from the last change seen until one ends the transitional status", async () => {
    const list = vi
      .spyOn(api, "listStatusChanges")
      .mockReturnValueOnce(page(withId(change("starting", "created"), "sc-1")))
      .mockReturnValueOnce(page())
      .mockReturnValueOnce(page(withId(change("running", "starting"), "sc-2")));
    const running = await settle(experiment("starting"), { wait: noWait });
    expect(running.status).toBe("running");
    expect(list.mock.calls.map(([q]) => q?.after)).toEqual([undefined, "sc-1", "sc-1"]);
  });

  it("gives up after the last read and keeps the transitional status for the caller", async () => {
    const list = vi.spyOn(api, "listStatusChanges").mockImplementation(() => page());
    await expect(settle(experiment("stopping"), { attempts: 3, wait: noWait })).rejects.toThrow(
      "Experiment ex-1 is still stopping",
    );
    expect(list).toHaveBeenCalledTimes(3);
  });

  it("follows a full page at once, without waiting", async () => {
    const full = Array.from({ length: 100 }, (_, i) => withId(change("paused", "running"), `sc-${i}`));
    vi.spyOn(api, "listStatusChanges")
      .mockReturnValueOnce(page(...full))
      .mockReturnValueOnce(page(withId(change("running", "starting"), "sc-100")));
    const wait = vi.fn(noWait);
    expect((await settle(experiment("starting"), { wait })).status).toBe("running");
    expect(wait).not.toHaveBeenCalled();
  });

  it("stops reading once the scene is gone", async () => {
    let gone = false;
    const list = vi.spyOn(api, "listStatusChanges").mockImplementation(() => {
      gone = true;
      return page();
    });
    const starting = experiment("starting");
    expect(await settle(starting, { wait: noWait, isCancelled: () => gone })).toBe(starting);
    expect(list).toHaveBeenCalledOnce();
  });
});
