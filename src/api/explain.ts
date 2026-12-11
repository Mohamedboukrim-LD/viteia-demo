/* What each call of the demo does, in plain words, for the "Behind the
   portal" drawer (Figma, direction C: "an annotation drawer that explains
   each API call in human terms"). Unknown paths get no explanation. */
const RULES: { method: string; path: RegExp; text: string }[] = [
  { method: "POST", path: /^\/auth\/token$/, text: "signed you in with your European identity" },
  { method: "GET", path: /^\/auth\/me$/, text: "read who you are and your organisation" },
  { method: "GET", path: /^\/testbeds$/, text: "listed the labs of the federation" },
  { method: "POST", path: /^\/bookings$/, text: "reserved both labs as one booking" },
  { method: "POST", path: /^\/assets$/, text: "stored your 3D site model for the twin" },
  { method: "POST", path: /^\/experiments$/, text: "created the experiment from the booking" },
  { method: "POST", path: /^\/experiments\/[^/]+\/start$/, text: "asked both labs to start the run" },
  { method: "GET", path: /^\/status-changes/, text: "followed the run until both labs answered" },
  { method: "GET", path: /^\/experiments\/[^/]+\/telemetry\?since=/, text: "read what the robot did about the obstacle" },
  { method: "GET", path: /^\/experiments\/[^/]+\/telemetry$/, text: "read the live figures of the run" },
  { method: "POST", path: /^\/experiments\/[^/]+\/events$/, text: "dropped an obstacle into the twin" },
  { method: "POST", path: /^\/experiments\/[^/]+\/stop$/, text: "asked both labs to stop safely" },
  { method: "GET", path: /^\/experiments\/[^/]+\/results$/, text: "collected the results of the run" },
];

export function explain(method: string, path: string): string | null {
  return RULES.find((r) => r.method === method && r.path.test(path))?.text ?? null;
}
