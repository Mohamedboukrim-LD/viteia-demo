import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type Experiment, type StatusChange } from "./client";
import { applySettled, failureMessage, settle } from "./settle";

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
  const status = (e: Experiment, changes: StatusChange[]) => applySettled(e, changes).experiment.status;

  it("takes the change that ends `starting`", () => {
    const { experiment: running, change: ended } = applySettled(experiment("starting"), HISTORY);
    expect(running.status).toBe("running");
    expect(running.telemetryStream).toBe("/experiments/ex-1/telemetry");
    expect(ended?.id).toBe("sc-running");
  });

  it("takes the change that ends `stopping`", () => {
    const { experiment: stopped } = applySettled({ ...experiment("stopping"), telemetryStream: "/x" }, HISTORY);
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
    expect(status(experiment("starting"), resumed)).toBe("starting");
    expect(status(experiment("starting"), [...resumed, change("failed", "starting")])).toBe("failed");
  });

  it("waits for the entry into the transitional status before taking a change", () => {
    // The new `starting` is not recorded yet: the earlier cycle's end must not count.
    const earlier = [change("starting", "created"), change("running", "starting"), change("paused", "running")];
    expect(status(experiment("starting"), earlier.slice(1))).toBe("starting");
    expect(status(experiment("starting"), [change("failed", "starting")])).toBe("starting");
  });

  it("leaves a status that is not transitional alone", () => {
    expect(applySettled(experiment("running"), HISTORY)).toEqual({ experiment: experiment("running") });
  });

  it("reports `failed` when a testbed does not confirm", () => {
    expect(status(experiment("starting"), [change("starting", "created"), change("failed", "starting")])).toBe(
      "failed",
    );
  });

  it("keeps the transitional status until the change arrives, and ignores other resources", () => {
    const other = [change("stopping", "running", "ex-2"), change("stopped", "stopping", "ex-2")];
    expect(status(experiment("stopping"), other)).toBe("stopping");
  });
});

describe("failureMessage", () => {
  const failed = (previousStatus: string, extra: Partial<StatusChange> = {}) =>
    failureMessage(applySettled(experiment(previousStatus as Experiment["status"]), [
      change(previousStatus, "running"),
      { ...change("failed", previousStatus), ...extra },
    ]));

  it("quotes the detail of the change, for a start or a stop", () => {
    expect(failed("starting", { detail: "Step 2 was not confirmed by tb-oulu-5g-xr within 60 s." })).toBe(
      "Experiment ex-1 failed to start: Step 2 was not confirmed by tb-oulu-5g-xr within 60 s.",
    );
    expect(failed("stopping", { testbedId: "tb-oulu-5g-xr" })).toBe(
      "Experiment ex-1 failed to stop: tb-oulu-5g-xr did not confirm its step.",
    );
  });

  it("is null when the experiment did not fail", () => {
    expect(failureMessage(applySettled(experiment("starting"), HISTORY))).toBeNull();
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
    expect(running.experiment.status).toBe("running");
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
    // A long history: the entry into `starting` closes the first page.
    const full = Array.from({ length: 100 }, (_, i) =>
      withId(i === 99 ? change("starting", "paused") : change("paused", "running"), `sc-${i}`),
    );
    const wait = vi.fn(noWait);
    vi.spyOn(api, "listStatusChanges")
      .mockReturnValueOnce(page(...full))
      .mockReturnValueOnce(page(withId(change("running", "starting"), "sc-100")));
    expect((await settle(experiment("starting"), { wait })).experiment.status).toBe("running");
    expect(wait).not.toHaveBeenCalled();
  });

  it("does not read for a status that is not transitional", async () => {
    const list = vi.spyOn(api, "listStatusChanges");
    expect(await settle(experiment("running"))).toEqual({ experiment: experiment("running") });
    expect(list).not.toHaveBeenCalled();
  });

  it("stops reading once cancelled", async () => {
    let gone = false;
    const list = vi.spyOn(api, "listStatusChanges").mockImplementation(() => {
      gone = true;
      return page();
    });
    const starting = experiment("starting");
    expect(await settle(starting, { wait: noWait, isCancelled: () => gone })).toEqual({ experiment: starting });
    expect(list).toHaveBeenCalledOnce();
  });
});
