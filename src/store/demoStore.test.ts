import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, errorMessage, type Experiment, type StatusChange, type Testbed } from "../api/client";
import { useApiLog } from "../api/log";
import { getMapCamera, saveMapCamera } from "../components/euMapLoad";
import { PROJECT_NAME, filterTestbeds, openProjectOf, useDemoStore } from "./demoStore";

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
    s.setTheme("dark");
    s.setRequestPhase("booked");
    s.setBooking({ id: "bk-1", status: "confirmed", window: { start: "", end: "" }, resources: [], createdAt: "" });
    s.reset();
    const after = useDemoStore.getState();
    expect(after.theme).toBe("dark");
    expect(after.requestPhase).toBe("idle");
    expect(after.booking).toBeNull();
  });

  it("forgets the run's obstacle and the map camera, so the next take starts clean", () => {
    const s = useDemoStore.getState();
    s.setObstacle({ eventId: "ev-0007", at: 26.4 });
    expect(useDemoStore.getState()).toMatchObject({ obstacleEventId: "ev-0007", obstacleAt: 26.4 });
    saveMapCamera({ center: [23.3, 42.7], zoom: 9, pitch: 50, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    s.reset();
    expect(useDemoStore.getState()).toMatchObject({ obstacleEventId: null, obstacleAt: null });
    expect(getMapCamera()).toBeNull();
  });
});

describe("sign-in and catalogue", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useDemoStore.getState().reset();
  });

  const PRINCIPAL = {
    subject: "usr-7f3a",
    kind: "person",
    displayName: "Demo user",
    organisation: { id: "org-demo-construction", name: "Demo construction company" },
    roles: ["user"],
    scopes: ["testbeds:read"],
    expiresAt: "2027-02-03T10:03:00Z",
  };

  // Answers like the mock: a token, the principal, then the catalogue.
  const mockFederation = (tokenStatus = 200) =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/auth/token")
        return tokenStatus === 200
          ? new Response(JSON.stringify({ accessToken: "fresh", tokenType: "Bearer", expiresIn: 3600 }), { status: 200 })
          : new Response(JSON.stringify({ title: "Credentials not accepted", status: tokenStatus }), {
              status: tokenStatus,
              statusText: "Unauthorized",
            });
      if (path === "/auth/me") return new Response(JSON.stringify(PRINCIPAL), { status: 200 });
      return new Response(JSON.stringify({ items: [tb("a", ["xr"])], total: 1 }), { status: 200 });
    });

  const logged = () => useApiLog.getState().calls.map((c) => `${c.method} ${c.path}`);

  it("signs in before the catalogue and logs each call once, in order", async () => {
    const fetchMock = mockFederation();
    useDemoStore.getState().reset();
    const { loadTestbeds, signIn } = useDemoStore.getState();
    // StrictMode, scene 2 and the app shell all ask at once.
    await Promise.all([loadTestbeds(), loadTestbeds(), signIn()]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(logged()).toEqual(["POST /auth/token", "GET /auth/me", "GET /testbeds"]);
    expect(useApiLog.getState().calls[0].request).toMatchObject({ grantType: "federated" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ grantType: "federated" });
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get("Authorization")).toBe("Bearer fresh");
    expect(useDemoStore.getState().principal?.organisation.name).toBe("Demo construction company");
    expect(useDemoStore.getState().testbeds.map((t) => t.id)).toEqual(["a"]);
  });

  it("does not ask again once loaded, and signs in again after a reset", async () => {
    const fetchMock = mockFederation();
    useDemoStore.getState().reset();
    await useDemoStore.getState().loadTestbeds();
    await useDemoStore.getState().loadTestbeds();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    useDemoStore.getState().reset();
    expect(useDemoStore.getState().principal).toBeNull();
    await useDemoStore.getState().loadTestbeds();
    expect(fetchMock).toHaveBeenCalledTimes(6);
    // The log was cleared by the reset: the new take starts with the same calls.
    expect(logged()).toEqual(["POST /auth/token", "GET /auth/me", "GET /testbeds"]);
  });

  it("stops before the catalogue when the token is refused", async () => {
    const fetchMock = mockFederation(401);
    useDemoStore.getState().reset();
    const failure = useDemoStore.getState().loadTestbeds();
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    expect(errorMessage(await failure.catch((e: unknown) => e))).toBe("401 Unauthorized on POST /auth/token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useApiLog.getState().calls).toMatchObject([
      { method: "POST", path: "/auth/token", error: "401 Unauthorized on POST /auth/token" },
    ]);
    expect(useDemoStore.getState().principal).toBeNull();
    // The sign-in screen shows the refusal and lets the person try again.
    expect(useDemoStore.getState()).toMatchObject({
      signInPending: false,
      signInError: "401 Unauthorized on POST /auth/token",
    });
  });

  it("shows the sign-in in progress, then clears it; a reset clears an earlier refusal", async () => {
    mockFederation();
    useDemoStore.setState({ signInError: "earlier" });
    useDemoStore.getState().reset();
    expect(useDemoStore.getState().signInError).toBeNull();
    const signingIn = useDemoStore.getState().signIn();
    expect(useDemoStore.getState().signInPending).toBe(true);
    await signingIn;
    expect(useDemoStore.getState()).toMatchObject({ signInPending: false, signInError: null });
    expect(logged()).toEqual(["POST /auth/token", "GET /auth/me"]);
  });
});

describe("settleExperiment", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useDemoStore.getState().reset();
  });

  const experiment = (status: Experiment["status"]): Experiment => ({
    id: "ex-1",
    bookingId: "bk-1",
    name: "Test",
    status,
    testbedIds: [],
    steps: [],
    createdAt: "2027-02-03T09:02:10Z",
  });
  const change = (id: string, status: string, previousStatus: string): StatusChange => ({
    id,
    kind: "experiment",
    resourceId: "ex-1",
    status,
    previousStatus,
    occurredAt: "2027-02-03T09:03:04Z",
  });
  const started = { items: [change("sc-1", "starting", "created"), change("sc-2", "running", "starting")] };

  it("stores the experiment at once and its final status when it arrives, reading once for every caller", async () => {
    const list = vi.spyOn(api, "listStatusChanges").mockResolvedValue(started);
    const { settleExperiment } = useDemoStore.getState();
    // Scene 2 starts it; scene 3 opens and joins it.
    const first = settleExperiment(experiment("starting"));
    expect(useDemoStore.getState().experiment?.status).toBe("starting");
    const second = settleExperiment(experiment("starting"));
    expect(second).toBe(first);
    expect((await first).experiment.status).toBe("running");
    expect(useDemoStore.getState().experiment?.status).toBe("running");
    expect(list).toHaveBeenCalledOnce();
  });

  it("stores nothing once the demo is reset", async () => {
    let answer!: (v: typeof started) => void;
    vi.spyOn(api, "listStatusChanges").mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const pending = useDemoStore.getState().settleExperiment(experiment("starting"));
    useDemoStore.getState().reset();
    answer(started);
    await pending;
    expect(useDemoStore.getState().experiment).toBeNull();
  });

  it("does not overwrite a newer status", async () => {
    let answer!: (v: typeof started) => void;
    vi.spyOn(api, "listStatusChanges").mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const pending = useDemoStore.getState().settleExperiment(experiment("starting"));
    useDemoStore.getState().setExperiment(experiment("stopped"));
    answer(started);
    await pending;
    expect(useDemoStore.getState().experiment?.status).toBe("stopped");
  });
});

describe("projects", () => {
  afterEach(() => useDemoStore.getState().reset());

  it("renames the open project: the scripted one, or the created one", () => {
    const s = useDemoStore.getState();
    expect(openProjectOf(s).name).toBe(PROJECT_NAME);
    s.renameProject("Tunnel north");
    expect(openProjectOf(useDemoStore.getState()).name).toBe("Tunnel north");
    useDemoStore.getState().createProject({ name: "Vineyard drone mapping", domains: ["iot"] }, { maxLatency: 20, when: "anytime", whenRange: null });
    useDemoStore.getState().renameProject("Vineyard mapping");
    const after = useDemoStore.getState();
    expect(after.createdProject?.name).toBe("Vineyard mapping");
    expect(after.scriptedName).toBe("Tunnel north");
  });

  it("keeps the created project when going back to the scripted one, and its filters when coming back", () => {
    const s = useDemoStore.getState();
    s.createProject({ name: "Vineyard drone mapping", domains: ["iot"] }, { maxLatency: 20, when: "anytime", whenRange: null });
    const made = useDemoStore.getState();
    expect(made.openProject).toBe("created");
    expect(made.activeDomains).toEqual(["iot"]);
    expect(made.maxLatency).toBe(20);
    made.openScriptedProject();
    const back = useDemoStore.getState();
    expect(back.openProject).toBe("scripted");
    expect(back.createdProject?.name).toBe("Vineyard drone mapping");
    expect(openProjectOf(back).name).toBe(PROJECT_NAME);
    expect(back.activeDomains).toEqual([]);
    expect(back.maxLatency).toBeNull();
    expect(back.when).toBe("next 2 weeks");
    back.openCreatedProject();
    const again = useDemoStore.getState();
    expect(openProjectOf(again).name).toBe("Vineyard drone mapping");
    expect(again.activeDomains).toEqual(["iot"]);
    expect(again.maxLatency).toBe(20);
    expect(again.when).toBe("anytime");
  });

  it("keeps a renamed scripted project once a project is created", () => {
    useDemoStore.getState().renameProject("Tunnel north");
    useDemoStore.getState().createProject({ name: "Vineyard drone mapping", domains: ["iot"] }, { maxLatency: null, when: "anytime", whenRange: null });
    useDemoStore.getState().openScriptedProject();
    expect(openProjectOf(useDemoStore.getState()).name).toBe("Tunnel north");
  });
});
