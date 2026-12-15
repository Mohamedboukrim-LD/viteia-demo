import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "./auth";
import { api, ApiError, errorMessage } from "./client";
import { EXPERIMENT_REQUEST, PROPOSAL } from "../data/proposal";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => auth.set("test-token"));
afterEach(() => vi.restoreAllMocks());

describe("authentication", () => {
  it("sends the federation token as a bearer on every call", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => jsonResponse(200, { items: [], total: 0 }));
    await api.listTestbeds();
    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer test-token");
  });

  it("obtains the token once before the first call when none is set", async () => {
    auth.set(null);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).endsWith("/auth/token")
        ? jsonResponse(200, { accessToken: "fresh", tokenType: "Bearer", expiresIn: 3600 })
        : jsonResponse(200, { items: [], total: 0 }),
    );
    await api.listTestbeds();
    await api.listTestbeds();
    const paths = fetchMock.mock.calls.map(([u]) => String(u));
    expect(paths.filter((p) => p.endsWith("/auth/token"))).toHaveLength(1);
    expect(new Headers(fetchMock.mock.calls[2][1]?.headers).get("Authorization")).toBe("Bearer fresh");
    // The token call itself carries no bearer: it is the one public operation.
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).has("Authorization")).toBe(false);
  });

  it("reads who is behind the token", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(200, { subject: "usr-7f3a", kind: "person", roles: ["user"] }),
    );
    const me = await api.getPrincipal();
    expect(me.subject).toBe("usr-7f3a");
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/auth\/me$/);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("Authorization")).toBe("Bearer test-token");
  });
});

describe("api.createBooking", () => {
  it("posts the booking request as JSON and returns the booking", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(201, { id: "bk-1", status: "confirmed" }),
    );
    const booking = await api.createBooking(PROPOSAL);
    expect(booking.id).toBe("bk-1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/bookings$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(PROPOSAL);
  });

  it("throws an ApiError carrying the problem body on 422", async () => {
    // A Response body can be read once: build a fresh one per call.
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(422, { title: "Requested QoS cannot be guaranteed", status: 422, violations: [] }),
    );
    await expect(api.createBooking(PROPOSAL)).rejects.toMatchObject({ status: 422 });
    try {
      await api.createBooking(PROPOSAL);
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).problem).toMatchObject({ status: 422 });
    }
  });
});

describe("errorMessage", () => {
  it("shows the status line when the API answered", () => {
    expect(errorMessage(new ApiError(422, "422 Unprocessable Entity on POST /bookings"))).toBe(
      "422 Unprocessable Entity on POST /bookings",
    );
  });

  it("points at the mock when the API could not be reached", () => {
    expect(errorMessage(new TypeError("Failed to fetch"))).toMatch(/not reachable.*npm run mock/);
  });
});

describe("api experiments", () => {
  it("creates an experiment inside a booking", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(201, { id: "ex-1", status: "created" }),
    );
    const request = EXPERIMENT_REQUEST("bk-1", ["as-1"]);
    const created = await api.createExperiment(request);
    expect(created.status).toBe("created");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/experiments$/);
    expect(JSON.parse(String(init?.body)).bookingId).toBe("bk-1");
  });

  it("starts and stops without a body", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(202, { id: "ex-1", status: "starting" }),
    );
    await api.startExperiment("ex-1");
    await api.stopExperiment("ex-1");
    const paths = fetchMock.mock.calls.map(([u]) => String(u));
    expect(paths[0]).toMatch(/\/experiments\/ex-1\/start$/);
    expect(paths[1]).toMatch(/\/experiments\/ex-1\/stop$/);
    expect(fetchMock.mock.calls[0][1]?.body).toBeUndefined();
  });
});

describe("api telemetry and results", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const batch = { experimentId: "ex-1", from: 0, to: 0, samples: [] };

  it("reads on from `since`, 0 included, and names the recorded run to the mock", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => jsonResponse(200, batch));
    await api.getTelemetry("ex-1");
    await api.getTelemetry("ex-1", 0, "highwayTwinObstacle");
    const [first, second] = fetchMock.mock.calls;
    expect(new URL(String(first[0])).search).toBe("");
    expect(new URL(String(second[0])).search).toBe("?since=0");
    expect(new Headers(first[1]?.headers).has("Prefer")).toBe(false);
    expect(new Headers(second[1]?.headers).get("Prefer")).toBe("example=highwayTwinObstacle");
  });

  it("sends no mock-only header to a real API (VITE_API_MOCK=false)", async () => {
    vi.stubEnv("VITE_API_MOCK", "false");
    vi.resetModules();
    const { api: real } = await import("./client");
    const { auth: realAuth } = await import("./auth");
    realAuth.set("test-token");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => jsonResponse(200, batch));
    await real.getTelemetry("ex-1", 26, "highwayTwinObstacle");
    await real.getResults("ex-1", "highwayTwinObstacle");
    expect(new URL(String(fetchMock.mock.calls[0][0])).search).toBe("?since=26");
    for (const [, init] of fetchMock.mock.calls) expect(new Headers(init?.headers).has("Prefer")).toBe(false);
  });
});

describe("api.uploadAsset", () => {
  it("sends multipart form data with the file and its metadata", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(201, { id: "as-1", status: "processing" }),
    );
    const file = new File([new Uint8Array(4)], "scene.glb", { type: "model/gltf-binary" });
    const asset = await api.uploadAsset(file, { name: "scene", visibility: "booking" });
    expect(asset.id).toBe("as-1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/assets$/);
    const form = init?.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect((form.get("file") as File).name).toBe("scene.glb");
    expect(form.get("name")).toBe("scene");
    expect(form.get("visibility")).toBe("booking");
    // The browser must set the multipart boundary itself.
    expect(new Headers(init?.headers).has("Content-Type")).toBe(false);
  });
});

describe("api lists, availability and status changes", () => {
  const urlOf = (fetchMock: ReturnType<typeof vi.spyOn>, i = 0) => new URL(String(fetchMock.mock.calls[i][0]));

  it("sends filters as query parameters, arrays comma-separated", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(200, { items: [], nextCursor: null }),
    );
    await api.listBookings({ status: ["confirmed", "pending"], testbed: "tb-sofia-robotics", limit: 10 });
    await api.listExperiments({ booking: "bk-1", status: [] });
    await api.listAssets();
    const bookings = urlOf(fetchMock, 0);
    expect(bookings.pathname).toBe("/bookings");
    expect(bookings.searchParams.get("status")).toBe("confirmed,pending");
    expect(bookings.searchParams.get("testbed")).toBe("tb-sofia-robotics");
    expect(bookings.searchParams.get("limit")).toBe("10");
    // Empty arrays and missing filters are left out.
    expect(urlOf(fetchMock, 1).search).toBe("?booking=bk-1");
    expect(urlOf(fetchMock, 2).search).toBe("");
  });

  it("asks for the availability of a testbed over a range", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(200, { testbedId: "tb-sofia-robotics", capabilities: [], maintenance: [] }),
    );
    await api.getTestbedAvailability("tb-sofia-robotics", {
      from: "2027-02-03T06:00:00Z",
      to: "2027-02-03T18:00:00Z",
      capability: ["cap-quadruped-01"],
    });
    const url = urlOf(fetchMock);
    expect(url.pathname).toBe("/testbeds/tb-sofia-robotics/availability");
    expect(url.searchParams.get("from")).toBe("2027-02-03T06:00:00Z");
    expect(url.searchParams.get("to")).toBe("2027-02-03T18:00:00Z");
    expect(url.searchParams.get("capability")).toBe("cap-quadruped-01");
  });

  it("reads the status changes after the last one seen", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => jsonResponse(200, { items: [] }));
    await api.listStatusChanges({ after: "sc-000813", resource: ["ex-2027-0391"] });
    const url = urlOf(fetchMock);
    expect(url.pathname).toBe("/status-changes");
    expect(url.searchParams.get("after")).toBe("sc-000813");
    expect(url.searchParams.get("resource")).toBe("ex-2027-0391");
  });
});

describe("api downloads", () => {
  it("asks for the report as PDF and returns it as a Blob", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), { status: 200, headers: { "Content-Type": "application/pdf" } }),
    );
    const report = await api.downloadReport("ex-1");
    expect(report).toBeInstanceOf(Blob);
    expect(report.type).toBe("application/pdf");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/experiments\/ex-1\/results\/report$/);
    const headers = init?.headers as Record<string, string>;
    expect(headers.Accept).toBe("application/pdf");
    expect(headers.Authorization).toBe("Bearer test-token");
  });

  it("asks for the telemetry as CSV", async () => {
    const body = "t,testbedId\n0,tb-1\n";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response(body, { status: 200, headers: { "Content-Type": "text/csv" } }),
    );
    const csv = await api.downloadTelemetryCsv("ex-1");
    expect(await csv.text()).toBe(body);
    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Accept).toBe("text/csv");
  });

  it("throws an ApiError when the results are not ready", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(409, { title: "Results are not available while the experiment runs", status: 409 }),
    );
    await expect(api.downloadReport("ex-1")).rejects.toMatchObject({ status: 409 });
  });
});

describe("api vocabulary, organisations and sandbox", () => {
  const call = (fetchMock: ReturnType<typeof vi.spyOn>, i = 0) => {
    const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit | undefined];
    return { url: new URL(String(url)), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined };
  };

  it("reads the vocabulary of some categories", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(200, { version: "2027.1", terms: [] }),
    );
    await api.getVocabulary({ category: ["metric", "step-role"] });
    const { url, method } = call(fetchMock);
    expect(method).toBe("GET");
    expect(url.pathname).toBe("/vocabulary");
    expect(url.searchParams.get("category")).toBe("metric,step-role");
  });

  it("pages through the access log of an asset", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(200, { assetId: "as-1", items: [], nextCursor: null }),
    );
    await api.listAssetAccess("as-1", { cursor: "c2", limit: 50 });
    const { url } = call(fetchMock);
    expect(url.pathname).toBe("/assets/as-1/access-log");
    expect(url.searchParams.get("cursor")).toBe("c2");
    expect(url.searchParams.get("limit")).toBe("50");
  });

  it("invites, updates and removes a member", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) =>
      init?.method === "DELETE" ? new Response(null, { status: 204 }) : jsonResponse(200, { id: "usr-1" }),
    );
    await api.inviteMember("org-1", { email: "a@b.example", roles: ["user"] });
    await api.updateMember("org-1", "usr-1", { status: "suspended" });
    await api.removeMember("org-1", "usr-1");
    expect(call(fetchMock, 0)).toMatchObject({ method: "POST", body: { email: "a@b.example", roles: ["user"] } });
    expect(call(fetchMock, 0).url.pathname).toBe("/organisations/org-1/members");
    const update = call(fetchMock, 1);
    expect(update.method).toBe("PATCH");
    expect(update.url.pathname).toBe("/organisations/org-1/members/usr-1");
    // Only the fields to change are sent.
    expect(update.body).toEqual({ status: "suspended" });
    const updateHeaders = fetchMock.mock.calls[1][1]?.headers as Record<string, string> | undefined;
    expect(updateHeaders?.["Content-Type"]).toBe("application/json");
    expect(call(fetchMock, 2)).toMatchObject({ method: "DELETE" });
    expect(call(fetchMock, 2).url.pathname).toBe("/organisations/org-1/members/usr-1");
  });

  it("returns the client secret once, on creation", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(201, { clientId: "ci", name: "CI", roles: ["user"], createdAt: "2027-01-20T10:18:00Z", clientSecret: "s" }),
    );
    const created = await api.createServiceClient("org-1", { name: "CI", roles: ["user"] });
    expect(created.clientSecret).toBe("s");
  });

  it("follows a sandbox participation from application to exit", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(200, { id: "sp-1", status: "applied" }),
    );
    await api.applyToSandbox({ solution: { name: "s", description: "d" }, frameworks: ["ai-act"], plannedTests: "t" });
    await api.decideSandboxParticipation("sp-1", {
      decision: "admit",
      criteria: [{ criterionId: "entry-1", met: true }],
      endsAt: "2027-06-30T23:59:59Z",
    });
    await api.exitSandboxParticipation("sp-1", { outcome: "withdrawn", summary: "Stopped the project" });
    await api.listSandboxParticipations({ status: ["admitted"] });
    expect(call(fetchMock, 0)).toMatchObject({ method: "POST", url: expect.objectContaining({ pathname: "/sandbox-participations" }) });
    expect(call(fetchMock, 1).url.pathname).toBe("/sandbox-participations/sp-1/decision");
    expect(call(fetchMock, 1).body.decision).toBe("admit");
    expect(call(fetchMock, 2).url.pathname).toBe("/sandbox-participations/sp-1/exit");
    expect(call(fetchMock, 3).url.search).toBe("?status=admitted");
  });

  it("throws an ApiError with the problem when the caller lacks the role", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse(403, { title: "Not allowed", status: 403 }),
    );
    await expect(api.listMembers("org-1")).rejects.toMatchObject({ status: 403, problem: { title: "Not allowed" } });
  });
});
