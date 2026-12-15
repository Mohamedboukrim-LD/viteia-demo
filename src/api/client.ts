import { auth } from "./auth";
import { readError } from "./errors";
import type { components, operations } from "./schema";

export { ApiError, errorMessage } from "./errors";

export type Testbed = components["schemas"]["Testbed"];
export type TestbedList = components["schemas"]["TestbedList"];
export type CapabilityList = components["schemas"]["CapabilityList"];
export type Domain = components["schemas"]["Domain"];
export type Booking = components["schemas"]["Booking"];
export type BookingRequest = components["schemas"]["BookingRequest"];
export type BookingProblem = components["schemas"]["BookingProblem"];
export type Experiment = components["schemas"]["Experiment"];
export type ExperimentRequest = components["schemas"]["ExperimentRequest"];
export type ExperimentEvent = components["schemas"]["ExperimentEvent"];
export type EventAck = components["schemas"]["EventAck"];
export type TelemetryBatch = components["schemas"]["TelemetryBatch"];
export type TelemetrySample = components["schemas"]["TelemetrySample"];
export type TelemetryEvent = components["schemas"]["TelemetryEvent"];
export type ExperimentResults = components["schemas"]["ExperimentResults"];
export type Asset = components["schemas"]["Asset"];
export type AssetVersionList = components["schemas"]["AssetVersionList"];
export type AssetVisibility = components["schemas"]["AssetVisibility"];
export type Availability = components["schemas"]["Availability"];
export type BookingList = components["schemas"]["BookingList"];
export type ExperimentList = components["schemas"]["ExperimentList"];
export type AssetList = components["schemas"]["AssetList"];
export type StatusChange = components["schemas"]["StatusChange"];
export type StatusChangeList = components["schemas"]["StatusChangeList"];
export type Vocabulary = components["schemas"]["Vocabulary"];
export type Scenario = components["schemas"]["Scenario"];
export type ExperimentManifest = components["schemas"]["ExperimentManifest"];
export type AssetAccessList = components["schemas"]["AssetAccessList"];
export type Organisation = components["schemas"]["Organisation"];
export type OrganisationRequest = components["schemas"]["OrganisationRequest"];
export type OrganisationList = components["schemas"]["OrganisationList"];
export type Member = components["schemas"]["Member"];
export type MemberInvitation = components["schemas"]["MemberInvitation"];
export type MemberUpdate = components["schemas"]["MemberUpdate"];
export type MemberList = components["schemas"]["MemberList"];
export type ServiceClientRequest = components["schemas"]["ServiceClientRequest"];
export type ServiceClientCreated = components["schemas"]["ServiceClientCreated"];
export type ServiceClientList = components["schemas"]["ServiceClientList"];
export type SandboxApplication = components["schemas"]["SandboxApplication"];
export type SandboxParticipation = components["schemas"]["SandboxParticipation"];
export type SandboxParticipationList = components["schemas"]["SandboxParticipationList"];
export type SandboxDecision = components["schemas"]["SandboxDecision"];
export type SandboxExit = components["schemas"]["SandboxExit"];
export type Principal = components["schemas"]["Principal"];

// Mock: http://localhost:4010 (Prism). Real gateway: set VITE_API_BASE to ".../v1".
const BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:4010";
// Mock-only requests (the `Prefer: example=` header). On unless VITE_API_MOCK
// says otherwise: a real gateway must not get a header its CORS may refuse.
const MOCK = (import.meta.env.VITE_API_MOCK ?? "true") !== "false";

async function authHeaders(): Promise<Record<string, string>> {
  return { Accept: "application/json", Authorization: `Bearer ${await auth.token()}` };
}

/* `example` names the recorded run the mock should answer with: Prism picks
   that example of the response (`Prefer: example=`). Sent to the mock only:
   a real API answers with the actual run, and `Prefer` is not a CORS-safe
   header, so a gateway that does not allow it would refuse the request. */
async function get<T>(path: string, example?: string): Promise<T> {
  const headers = await authHeaders();
  if (example && MOCK) headers.Prefer = `example=${example}`;
  const res = await fetch(`${BASE}${path}`, { headers });
  if (!res.ok) throw await readError(res, "GET", path);
  return (await res.json()) as T;
}

/* A file to save (CSV, PDF). A plain link cannot send the bearer token, so the
   portal fetches the file and saves the Blob. */
async function getBlob(path: string, accept: string): Promise<Blob> {
  const res = await fetch(`${BASE}${path}`, { headers: { ...(await authHeaders()), Accept: accept } });
  if (!res.ok) throw await readError(res, "GET", path);
  return res.blob();
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { ...(await authHeaders()), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw await readError(res, "POST", path);
  return (await res.json()) as T;
}

async function patch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "PATCH",
    headers: { ...(await authHeaders()), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await readError(res, "PATCH", path);
  return (await res.json()) as T;
}

async function postForm<T>(path: string, form: FormData): Promise<T> {
  // No Content-Type header: the browser sets multipart/form-data with the boundary.
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers: await authHeaders(), body: form });
  if (!res.ok) throw await readError(res, "POST", path);
  return (await res.json()) as T;
}

async function del(path: string): Promise<void> {
  const res = await fetch(`${BASE}${path}`, { method: "DELETE", headers: await authHeaders() });
  if (!res.ok) throw await readError(res, "DELETE", path);
}

type QueryOf<Op extends keyof operations> = NonNullable<operations[Op]["parameters"]["query"]>;

/* Arrays are comma-separated (`style: form, explode: false` in the spec);
   undefined values and empty arrays are left out. */
function withQuery(path: string, query: Record<string, string | number | string[] | undefined> = {}): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || (Array.isArray(value) && value.length === 0)) continue;
    qs.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return qs.size ? `${path}?${qs}` : path;
}

export const api = {
  // Who is behind the token. POST /auth/token is in auth.ts: it is the one call without a bearer.
  getPrincipal: () => get<Principal>("/auth/me"),

  // The mock ignores query params and returns the whole catalogue; the client filters.
  listTestbeds: (query?: QueryOf<"listTestbeds">) => get<TestbedList>(withQuery("/testbeds", query)),
  getTestbed: (id: string) => get<Testbed>(`/testbeds/${id}`),
  listTestbedCapabilities: (id: string) =>
    get<CapabilityList>(`/testbeds/${id}/capabilities`),
  getTestbedAvailability: (id: string, query: QueryOf<"getTestbedAvailability">) =>
    get<Availability>(withQuery(`/testbeds/${id}/availability`, query)),

  listBookings: (query?: QueryOf<"listBookings">) => get<BookingList>(withQuery("/bookings", query)),

  createBooking: (body: BookingRequest) => post<Booking>("/bookings", body),
  getBooking: (id: string) => get<Booking>(`/bookings/${id}`),
  cancelBooking: (id: string) => del(`/bookings/${id}`),

  listExperiments: (query?: QueryOf<"listExperiments">) => get<ExperimentList>(withQuery("/experiments", query)),
  createExperiment: (body: ExperimentRequest) => post<Experiment>("/experiments", body),
  getExperiment: (id: string) => get<Experiment>(`/experiments/${id}`),
  startExperiment: (id: string) => post<Experiment>(`/experiments/${id}/start`),
  injectEvent: (id: string, event: ExperimentEvent) => post<EventAck>(`/experiments/${id}/events`, event),
  stopExperiment: (id: string) => post<Experiment>(`/experiments/${id}/stop`),

  // Batch form. The stream form (text/event-stream) is not used by the demo.
  getTelemetry: (id: string, since?: number, example?: string) =>
    get<TelemetryBatch>(`/experiments/${id}/telemetry${since !== undefined ? `?since=${since}` : ""}`, example),
  getResults: (id: string, example?: string) => get<ExperimentResults>(`/experiments/${id}/results`, example),
  downloadTelemetryCsv: (id: string) => getBlob(`/experiments/${id}/telemetry`, "text/csv"),
  downloadReport: (id: string) => getBlob(`/experiments/${id}/results/report`, "application/pdf"),

  uploadAsset: (file: File, meta: { name: string; visibility?: AssetVisibility; description?: string }) => {
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("name", meta.name);
    if (meta.visibility) form.append("visibility", meta.visibility);
    if (meta.description) form.append("description", meta.description);
    return postForm<Asset>("/assets", form);
  },
  listAssets: (query?: QueryOf<"listAssets">) => get<AssetList>(withQuery("/assets", query)),
  getAsset: (id: string) => get<Asset>(`/assets/${id}`),
  listAssetVersions: (id: string) => get<AssetVersionList>(`/assets/${id}/versions`),
  listAssetAccess: (id: string, query?: QueryOf<"listAssetAccess">) =>
    get<AssetAccessList>(withQuery(`/assets/${id}/access-log`, query)),
  deleteAsset: (id: string) => del(`/assets/${id}`),

  // Batch form. EventSource cannot send the bearer token, so a browser reads
  // the stream form with fetch; the demo does not use it.
  listStatusChanges: (query?: QueryOf<"listStatusChanges">) =>
    get<StatusChangeList>(withQuery("/status-changes", query)),

  getVocabulary: (query?: QueryOf<"getVocabulary">) => get<Vocabulary>(withQuery("/vocabulary", query)),

  listOrganisations: (query?: QueryOf<"listOrganisations">) =>
    get<OrganisationList>(withQuery("/organisations", query)),
  createOrganisation: (body: OrganisationRequest) => post<Organisation>("/organisations", body),
  getOrganisation: (orgId: string) => get<Organisation>(`/organisations/${orgId}`),
  listMembers: (orgId: string, query?: QueryOf<"listMembers">) =>
    get<MemberList>(withQuery(`/organisations/${orgId}/members`, query)),
  inviteMember: (orgId: string, body: MemberInvitation) => post<Member>(`/organisations/${orgId}/members`, body),
  updateMember: (orgId: string, memberId: string, body: MemberUpdate) =>
    patch<Member>(`/organisations/${orgId}/members/${memberId}`, body),
  removeMember: (orgId: string, memberId: string) => del(`/organisations/${orgId}/members/${memberId}`),
  listServiceClients: (orgId: string) => get<ServiceClientList>(`/organisations/${orgId}/clients`),
  createServiceClient: (orgId: string, body: ServiceClientRequest) =>
    post<ServiceClientCreated>(`/organisations/${orgId}/clients`, body),
  deleteServiceClient: (orgId: string, clientId: string) => del(`/organisations/${orgId}/clients/${clientId}`),

  listSandboxParticipations: (query?: QueryOf<"listSandboxParticipations">) =>
    get<SandboxParticipationList>(withQuery("/sandbox-participations", query)),
  applyToSandbox: (body: SandboxApplication) => post<SandboxParticipation>("/sandbox-participations", body),
  getSandboxParticipation: (id: string) => get<SandboxParticipation>(`/sandbox-participations/${id}`),
  decideSandboxParticipation: (id: string, body: SandboxDecision) =>
    post<SandboxParticipation>(`/sandbox-participations/${id}/decision`, body),
  exitSandboxParticipation: (id: string, body: SandboxExit) =>
    post<SandboxParticipation>(`/sandbox-participations/${id}/exit`, body),
};
