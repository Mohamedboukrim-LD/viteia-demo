import type { Domain, Testbed } from "../api/client";
import type { IconName } from "../components/icons";
import antenna from "../assets/photos/antenna.jpg";
import cellTower from "../assets/photos/cell-tower.jpg";
import hpcCluster from "../assets/photos/hpc-cluster.jpg";
import robotArmLab from "../assets/photos/robot-arm-lab.jpg";
import robotDog from "../assets/photos/robot-dog.jpg";
import sofiaRobot from "../assets/photos/sofia-robot.jpg";
import tunnel from "../assets/photos/tunnel.jpg";
import vrOrange from "../assets/photos/vr-orange.jpg";
import vrHeadset from "../assets/photos/vr-headset.jpg";
import vrWoman from "../assets/photos/vr-woman.jpg";
import weatherSensors from "../assets/photos/weather-sensors.jpg";

/* Presentation content of the design (Figma, page Ideas, direction C) that
   the API does not carry: photos, short labels, names of countries.
   Photos: the Figma's stock library (Unsplash, free licence), placeholders
   until the partners send photos of their labs. Limerick, Lisbon, Nicosia
   and Berlin: public-domain / CC0 photos (Wikimedia Commons, rawpixel).
   Oulu's antenna: Vally Mulford on Unsplash (Unsplash License),
   unsplash.com/photos/FYxMjNEOxCo, 1200 × 720 for sharp retina cards. */

export const PHOTOS = { antenna, robotArmLab, robotDog, sofiaRobot, tunnel, vrOrange, vrWoman };

const TESTBED_PHOTO: Record<string, string> = {
  "tb-sofia-robotics": sofiaRobot,
  "tb-oulu-5g-xr": antenna,
  "tb-athens-xr": vrOrange,
  "tb-stuttgart-vr": vrWoman,
  "tb-milan-factory": robotArmLab,
  "tb-naples-robotics": robotDog,
  "tb-limerick-hpc": hpcCluster,
  "tb-lisbon-iot": weatherSensors,
  "tb-nicosia-xr": vrHeadset,
  "tb-berlin-5g": cellTower,
};

/** Photo of a testbed, or null: the card then shows the domain icon. */
export const photoOf = (id: string): string | null => TESTBED_PHOTO[id] ?? null;

export const DOMAIN_LABEL: Record<Domain, string> = {
  digital_twin: "Digital twin",
  xr: "XR (VR / AR)",
  robotics: "Robotics",
  "5g": "5G network",
  hpc: "HPC",
  iot: "IoT sensors",
  simulation: "Simulation",
};

/* One icon per capability (Phosphor), for the new-project tiles and the sidebar */
export const DOMAIN_ICON: Record<Domain, IconName> = {
  digital_twin: "cubeFocus",
  xr: "headset",
  robotics: "robot",
  "5g": "antenna",
  hpc: "chip",
  iot: "wifi",
  simulation: "atom",
};

/* Short form, for tags and map pills */
export const DOMAIN_SHORT: Record<Domain, string> = {
  digital_twin: "Digital twin",
  xr: "XR",
  robotics: "Robotics",
  "5g": "5G",
  hpc: "HPC",
  iot: "IoT",
  simulation: "Simulation",
};

/* Lower case, inside the assistant's sentences ("needs a digital twin and 5G") */
export const DOMAIN_WORD: Record<Domain, string> = {
  digital_twin: "a digital twin",
  xr: "XR",
  robotics: "robotics",
  "5g": "5G",
  hpc: "HPC",
  iot: "IoT sensors",
  simulation: "simulation",
};

/** "a", "a or b", "a, b or c" (conjunction: "and" or "or") */
export function joinWords(words: string[], conjunction: "and" | "or"): string {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} ${conjunction} ${words[words.length - 1]}`;
}


const regions = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
export const countryName = (code: string) => regions?.of(code) ?? code;

/** "Sofia · Robotics", "Oulu · 5G / XR", "Lisbon · offline" */
export function pillLabel(t: Testbed): string {
  if (t.status !== "online") return `${t.location.city} · ${t.status === "maintenance" ? "maintenance" : "offline"}`;
  const [a, b] = t.domains.map((d) => DOMAIN_SHORT[d]);
  // Two short names fit ("5G / XR"); otherwise the first one only.
  return `${t.location.city} · ${b && a.length + b.length <= 8 ? `${a} / ${b}` : a}`;
}

/** The big number of a lab: the delay it guarantees, or its frame rate. */
export function headline(t: Testbed): { value: number; unit: string; label: string } | null {
  if (t.qos.maxLatencyMs != null) return { value: t.qos.maxLatencyMs, unit: "ms", label: "Guaranteed delay" };
  if (t.qos.minFrameRate != null) return { value: t.qos.minFrameRate, unit: "fps", label: "Guaranteed frame rate" };
  return null;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** Seconds as mm:ss, for run clocks and event times. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Tue 3 Feb, 09:00 (UTC) */
export function slot(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return `${day.replace(",", "")}, ${time}`;
}
