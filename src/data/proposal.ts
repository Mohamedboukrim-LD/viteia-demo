import type { BookingRequest, Domain, ExperimentEvent, ExperimentRequest, Testbed } from "../api/client";
import { DOMAIN_WORD, joinWords } from "./look";

/* Scripted content of scene 2. There is no LLM: the assistant's answer is
   written here and matches the example in openapi.yaml. */

export const USER_REQUEST =
  "I want to test a digital twin of a highway construction site, with a robot inspecting a tunnel.";

/* The answer's first line, in bold (Figma, direction C, "Book") */
export const ASSISTANT_LEAD = "Good news: two labs can run this together.";

const ASSISTANT_OPENING = "I found a combination on two testbeds. ";
const ASSISTANT_DETAIL =
  "Sofia Robotics Lab provides a quadruped inspection robot and the site digital twin runtime. Oulu 5G/XR Lab provides a private 5G slice and two headsets to follow the site in VR. Both guarantee the latency and frame rate you need. I will load your site model tunnel_entrance_v3.glb into the twin.";

export const ASSISTANT_REPLY = ASSISTANT_OPENING + ASSISTANT_DETAIL;

/* The site model the user brings. In the demo it is a placeholder file: the
   mock accepts any upload and answers with the asset metadata. */
export const SITE_MODEL = {
  fileName: "tunnel_entrance_v3.glb",
  name: "tunnel_entrance_v3",
  description: "Highway tunnel north entrance, as built, week 5",
  visibility: "booking" as const,
};

export const PROPOSAL: BookingRequest = {
  purpose: "Test a digital twin of a highway construction site with a robot inspecting a tunnel",
  window: { start: "2027-02-03T09:00:00Z", end: "2027-02-03T11:00:00Z" },
  resources: [
    { testbedId: "tb-sofia-robotics", capabilityId: "cap-quadruped-01", quantity: 1 },
    { testbedId: "tb-sofia-robotics", capabilityId: "cap-dt-engine", quantity: 1 },
    { testbedId: "tb-oulu-5g-xr", capabilityId: "cap-5g-slice", quantity: 1 },
    { testbedId: "tb-oulu-5g-xr", capabilityId: "cap-xr-headset", quantity: 2 },
  ],
  qos: { maxLatencyMs: 20, minFrameRate: 90 },
};

/* The labs of the plan above, and what the test needs from them (the
   capabilities of the plan: digital twin runtime, robot, 5G slice, XR
   headsets). Only these two labs have capabilities in the specification, so
   they are the labs the plan can book. */
export const PLAN_LAB_IDS = [...new Set(PROPOSAL.resources.map((r) => r.testbedId))];
export const TEST_NEEDS: Domain[] = ["digital_twin", "robotics", "5g", "xr"];

/* The XR headsets a booking asks for: the headsets connected in the
   telemetry are judged against them. The scripted lab's capability, or the
   one a plan derives for another XR lab (plan/model.ts, "cap-<lab>-xr"). */
export const headsetsBooked = (booking: BookingRequest) =>
  booking.resources
    .filter((r) => r.capabilityId === "cap-xr-headset" || r.capabilityId.endsWith("-xr"))
    .reduce((n, r) => n + (r.quantity ?? 1), 0);

/** "A", "A and B", "A, B and C" */
const names = (labs: Testbed[]) => joinWords(labs.map((t) => t.name), "and");

/* The assistant starts from the labs the user picked in Discover ("Add to
   your request"): it keeps the ones that fit, adds the ones that are missing
   and says so. With no picks it gives the scripted answer, unchanged. There
   is no LLM: the sentences come from the picks and the domains of the labs
   in the catalogue. */
export function assistantFor(picks: Testbed[], catalogue: Testbed[]): { lead: string; reply: string } {
  if (picks.length === 0) return { lead: ASSISTANT_LEAD, reply: ASSISTANT_REPLY };

  const kept = picks.filter((t) => PLAN_LAB_IDS.includes(t.id));
  const extra = picks.filter((t) => !PLAN_LAB_IDS.includes(t.id));
  const added = PLAN_LAB_IDS.filter((id) => !picks.some((t) => t.id === id)).map(
    (id) => catalogue.find((t) => t.id === id)?.name ?? id,
  );
  const offered = TEST_NEEDS.filter((d) => picks.some((t) => t.domains.includes(d)));
  const missing = TEST_NEEDS.filter((d) => !offered.includes(d));
  const words = (domains: Domain[]) => joinWords(domains.map((d) => DOMAIN_WORD[d]), "and");

  if (kept.length === PLAN_LAB_IDS.length) {
    return {
      lead: "Good news: the labs you picked can run this together.",
      reply: [
        `Both labs you picked fit this test.${extra.length ? ` ${names(extra)} ${extra.length > 1 ? "are" : "is"} not needed.` : ""}`,
        ASSISTANT_DETAIL,
      ].join(" "),
    };
  }
  if (kept.length > 0) {
    return {
      lead: ASSISTANT_LEAD,
      reply: [
        `I kept ${names(kept)} from your picks and added ${joinWords(added, "and")} for ${words(missing)}.${extra.length ? ` ${names(extra)} ${extra.length > 1 ? "are" : "is"} not needed.` : ""}`,
        ASSISTANT_DETAIL,
      ].join(" "),
    };
  }
  return {
    lead: "Good news: two other labs can run this together.",
    reply: [
      offered.length
        ? `${names(picks)} ${picks.length > 1 ? "offer" : "offers"} ${words(offered)}, but this test also needs ${words(missing)}. So I chose two other labs.`
        : `Your picks do not cover what this test needs: ${words(missing)}. So I chose two other labs.`,
      ASSISTANT_DETAIL,
    ].join(" "),
  };
}

export const CAPABILITY_LABEL: Record<string, string> = {
  "cap-quadruped-01": "Quadruped inspection robot",
  "cap-dt-engine": "Site digital twin runtime",
  "cap-5g-slice": "Private 5G slice",
  "cap-xr-headset": "XR headset",
};

// Zones in the scenario frame (the site model's glTF frame, metres, Y up), as
// drawn in TwinScene.
export const SCENARIO_ZONES = [
  { id: "red-zone-1", kind: "restricted", footprint: [[6.5, -3.5], [11.5, -3.5], [11.5, 3.5], [6.5, 3.5]], heightM: 4 },
  { id: "red-zone-2", kind: "restricted", footprint: [[-5, -6.5], [1, -6.5], [1, -3.5], [-5, -3.5]], heightM: 4 },
] satisfies NonNullable<ExperimentRequest["scenario"]["zones"]>;

export const EXPERIMENT_REQUEST = (bookingId: string, assetIds: string[]): ExperimentRequest => ({
  bookingId,
  name: "Tunnel inspection with quadruped robot",
  scenario: {
    name: "highway-site-tunnel-inspection",
    assetIds,
    zones: SCENARIO_ZONES,
    schedule: [
      { at: 1200, type: "network-degradation", testbedId: "tb-oulu-5g-xr", payload: { extraLatencyMs: 30, durationS: 60 } },
    ],
    parameters: { durationMinutes: 90, inspectionRoute: "tunnel-north" },
  },
  steps: [
    { order: 1, testbedId: "tb-sofia-robotics", role: "run-twin", description: "Run the site digital twin and the robot" },
    { order: 2, testbedId: "tb-oulu-5g-xr", role: "stream-xr", description: "Stream the twin to two headsets over the 5G slice" },
  ],
});

/* The testbed whose virtual world the twin view (scene 3) shows. */
export const TWIN_TESTBED_ID = "tb-sofia-robotics";

/* Where TwinScene drops the boulder, in the scenario frame. One value for the
   API payload and the view. On the robot's route, before the tunnel mouth
   (11 m): the robot meets it at the end of the scenario, whenever it is
   added. Added once the worker has left (00:26), it lands about 5 m ahead of
   the robot (x 5.6); about 3 m at 00:28. */
export const OBSTACLE_POSITION = { x: 10.5, y: 0, z: 0 };

export const OBSTACLE_EVENT: ExperimentEvent = {
  type: "obstacle",
  testbedId: TWIN_TESTBED_ID,
  payload: { position: OBSTACLE_POSITION, size: "large" },
};

/* Where the obstacle lands, as the run card names it. Demo content: the API
   payload above carries a position, not a place name. */
export const OBSTACLE_PLACE = "tunnel entrance";

export const obstacleInjectedMessage = (eventId: string) => `Obstacle placed at the ${OBSTACLE_PLACE} (${eventId})`;

/* The recorded run with the obstacle, as the mock names it in openapi.yaml
   (telemetry and results): the robot detects the obstacle and stops 1 m
   before it at t = 30. A real API answers with what the testbed recorded. */
export const OBSTACLE_RUN_EXAMPLE = "highwayTwinObstacle";
