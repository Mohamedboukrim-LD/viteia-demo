import { create } from "zustand";
import { auth } from "../api/auth";
import { api, errorMessage, type Asset, type Booking, type BookingRequest, type Domain, type Experiment, type Principal, type Testbed, type TelemetryBatch } from "../api/client";
import { tracked, useApiLog } from "../api/log";
import { isTransitional, settle, type Settled } from "../api/settle";

export type Theme = "dark" | "light";

export type RequestPhase = "idle" | "typing" | "sent" | "proposed" | "booking" | "booked" | "uploading" | "starting" | "started";
export type TwinPhase = "running" | "event" | "stopping" | "stopped";
type DemoState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;

  // Who is signed in, from GET /auth/me after the token exchange. The
  // sign-in screen shows the exchange in progress and a refused one.
  principal: Principal | null;
  signInPending: boolean;
  signInError: string | null;
  signIn: () => Promise<void>;

  testbeds: Testbed[];
  setTestbeds: (items: Testbed[]) => void;
  loadTestbeds: () => Promise<void>;
  activeDomains: Domain[];
  toggleDomain: (domain: Domain) => void;
  setDomains: (domains: Domain[]) => void;
  // The lab whose photo card is open in the catalogue.
  selectedTestbedId: string | null;
  setSelectedTestbedId: (id: string | null) => void;

  // Request scene
  requestPhase: RequestPhase;
  setRequestPhase: (phase: RequestPhase) => void;
  requestText: string;
  setRequestText: (text: string) => void;
  proposal: BookingRequest | null;
  setProposal: (p: BookingRequest | null) => void;
  booking: Booking | null;
  setBooking: (b: Booking | null) => void;
  asset: Asset | null;
  setAsset: (a: Asset | null) => void;
  // Experiment (scene 2 end, scene 3)
  experiment: Experiment | null;
  setExperiment: (e: Experiment | null) => void;
  // Stores the experiment and follows it to the end of its `starting` or
  // `stopping`, whichever scene is open; the store gets the final status.
  settleExperiment: (e: Experiment) => Promise<Settled>;
  twinPhase: TwinPhase;
  setTwinPhase: (phase: TwinPhase) => void;
  telemetry: TelemetryBatch | null;
  setTelemetry: (b: TelemetryBatch | null) => void;
  // Results scene
  showDocs: boolean;
  setShowDocs: (v: boolean) => void;

  reset: () => void;
};

const initial = {
  theme: "dark" as Theme,
  principal: null as Principal | null,
  signInPending: false,
  signInError: null as string | null,
  testbeds: [] as Testbed[],
  activeDomains: [] as Domain[],
  selectedTestbedId: null as string | null,
  requestPhase: "idle" as RequestPhase,
  requestText: "",
  proposal: null as BookingRequest | null,
  booking: null as Booking | null,
  asset: null as Asset | null,
  experiment: null as Experiment | null,
  twinPhase: "running" as TwinPhase,
  telemetry: null as TelemetryBatch | null,
  showDocs: false,
};

/* The sign-in and the catalogue request in flight, each shared by every
   caller. StrictMode runs effects twice, and scene 2 can ask while scene 1's
   request is still out: both get the same request, so each call appears once
   in the API log. */
let signingIn: Promise<void> | null = null;
let loadingTestbeds: Promise<void> | null = null;

/* The status-change reading in flight, shared the same way: scene 2 starts
   it and scene 3 or 4 may open before it ends. It belongs to the store, not
   to a scene, so moving on does not leave the experiment `starting` or
   `stopping`. Only a reset stops it: `generation` moves on, and a reading
   from before the reset stores nothing. */
let settling: { id: string; status: Experiment["status"]; promise: Promise<Settled> } | null = null;
let generation = 0;

export const useDemoStore = create<DemoState>((set, get) => ({
  ...initial,
  setTheme: (theme) => set({ theme }),
  // POST /auth/token (grant `federated`), then GET /auth/me.
  signIn: () => {
    if (get().principal) return Promise.resolve();
    if (!signingIn) {
      set({ signInPending: true, signInError: null });
      signingIn = auth
        .token()
        .then(() => tracked({ method: "GET", path: "/auth/me" }, 200, () => api.getPrincipal()))
        .then((principal) => set({ principal, signInPending: false }))
        .catch((e: unknown) => {
          set({ signInPending: false, signInError: errorMessage(e) });
          throw e;
        })
        .finally(() => {
          signingIn = null;
        });
    }
    return signingIn;
  },
  setTestbeds: (testbeds) => set({ testbeds }),
  // After the sign-in, so the API log always starts with the same three calls.
  loadTestbeds: () => {
    if (get().testbeds.length) return Promise.resolve();
    loadingTestbeds ??= get()
      .signIn()
      .then(() => tracked({ method: "GET", path: "/testbeds" }, 200, () => api.listTestbeds()))
      .then((list) => set({ testbeds: list.items }))
      .finally(() => {
        loadingTestbeds = null;
      });
    return loadingTestbeds;
  },
  toggleDomain: (domain) =>
    set((s) => ({
      activeDomains: s.activeDomains.includes(domain)
        ? s.activeDomains.filter((d) => d !== domain)
        : [...s.activeDomains, domain],
    })),
  setDomains: (activeDomains) => set({ activeDomains }),
  setSelectedTestbedId: (selectedTestbedId) => set({ selectedTestbedId }),
  setRequestPhase: (requestPhase) => set({ requestPhase }),
  setRequestText: (requestText) => set({ requestText }),
  setProposal: (proposal) => set({ proposal }),
  setBooking: (booking) => set({ booking }),
  setAsset: (asset) => set({ asset }),
  setExperiment: (experiment) => set({ experiment }),
  settleExperiment: (experiment) => {
    set({ experiment });
    if (!isTransitional(experiment.status)) return Promise.resolve({ experiment });
    if (settling?.id === experiment.id && settling.status === experiment.status) return settling.promise;
    const from = experiment.status;
    const started = generation;
    const current = () => started === generation;
    const promise = settle(experiment, { isCancelled: () => !current() })
      .then((settled) => {
        // Only over the status it settled: a newer one (a stop) wins.
        const stored = get().experiment;
        if (current() && stored?.id === experiment.id && stored.status === from) set({ experiment: settled.experiment });
        return settled;
      })
      .finally(() => {
        if (settling?.promise === promise) settling = null;
      });
    settling = { id: experiment.id, status: from, promise };
    return promise;
  },
  setTwinPhase: (twinPhase) => set({ twinPhase }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setShowDocs: (showDocs) => set({ showDocs }),
  // Theme survives a reset on purpose: the recording starts in the chosen theme.
  // The token does not: the next take signs in again, in the API log too.
  reset: () => {
    generation++;
    settling = null;
    auth.set(null);
    useApiLog.getState().clear();
    set((s) => ({ ...initial, theme: s.theme }));
  },
}));

export function filterTestbeds(testbeds: Testbed[], activeDomains: Domain[]): Testbed[] {
  return activeDomains.length === 0
    ? testbeds
    : testbeds.filter((t) => t.domains.some((d) => activeDomains.includes(d)));
}
