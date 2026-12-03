import { afterEach, describe, expect, it, vi } from "vitest";
import { auth } from "../api/auth";
import type { Testbed } from "../api/client";
import { useApiLog } from "../api/log";
import { filterTestbeds, useDemoStore } from "./demoStore";

const tb = (id: string, domains: Testbed["domains"]): Testbed => ({
  id,
  name: id,
  operator: "demo",
  location: { city: "x", country: "XX", lat: 0, lon: 0 },
  domains,
  status: "online",
  engines: [],
  qos: {},
});

describe("filterTestbeds", () => {
  const all = [tb("a", ["xr"]), tb("b", ["robotics", "digital_twin"]), tb("c", ["5g"])];

  it("returns everything when no domain is active", () => {
    expect(filterTestbeds(all, [])).toHaveLength(3);
  });

  it("keeps testbeds offering at least one active domain (OR)", () => {
    expect(filterTestbeds(all, ["xr", "5g"]).map((t) => t.id)).toEqual(["a", "c"]);
  });
});

describe("demo store reset", () => {
  it("clears the request flow but keeps the theme", () => {
    const s = useDemoStore.getState();
    s.setTheme("contrast");
    s.setRequestPhase("booked");
    s.setBooking({ id: "bk-1", status: "confirmed", window: { start: "", end: "" }, resources: [], createdAt: "" });
    s.reset();
    const after = useDemoStore.getState();
    expect(after.theme).toBe("contrast");
    expect(after.requestPhase).toBe("idle");
    expect(after.booking).toBeNull();
  });
});

describe("loadTestbeds", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useDemoStore.getState().reset();
  });

  const mockCatalogue = () => {
    auth.set("test-token");
    return vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response(JSON.stringify({ items: [tb("a", ["xr"])], total: 1 }), { status: 200 }),
    );
  };

  it("shares one request between callers and logs it once", async () => {
    const fetchMock = mockCatalogue();
    useDemoStore.getState().reset();
    const { loadTestbeds } = useDemoStore.getState();
    await Promise.all([loadTestbeds(), loadTestbeds()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useDemoStore.getState().testbeds.map((t) => t.id)).toEqual(["a"]);
    expect(useApiLog.getState().calls).toMatchObject([
      { method: "GET", path: "/testbeds", pending: false, response: { status: 200 } },
    ]);
  });

  it("does not ask again once loaded, and asks again after a reset", async () => {
    const fetchMock = mockCatalogue();
    useDemoStore.getState().reset();
    await useDemoStore.getState().loadTestbeds();
    await useDemoStore.getState().loadTestbeds();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    useDemoStore.getState().reset();
    await useDemoStore.getState().loadTestbeds();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(useApiLog.getState().calls).toHaveLength(1);
  });
});
