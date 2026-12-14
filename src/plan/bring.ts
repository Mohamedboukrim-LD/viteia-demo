import type { Domain, Testbed } from "../api/client";
import type { IconName } from "../components/icons";
import { SITE_MODEL } from "../data/proposal";

/* "What I'm bringing": the things the user brings to the test (software, an
   AI model, a 3D model or digital twin, an XR app, data, a physical device),
   how each one gets to its lab (uploaded, connected remotely, shipped or
   brought in person) and which lab it goes to. The assistant suggests the
   lab and checks every item against it. Once booked, the items become the
   checklist for test day. Front end only, simulated: the formats each lab
   takes are written here, uploads, connection tests and parcels are timers
   (planStore). */

export type ItemKind = "software" | "ai-model" | "twin" | "xr-app" | "data" | "device";
export type Delivery = "upload" | "remote" | "ship" | "carry";

export type FormatId =
  | "container"
  | "ros2"
  | "exe"
  | "onnx"
  | "pytorch"
  | "tensorflow"
  | "glb"
  | "gltf"
  | "fbx"
  | "obj"
  | "openxr"
  | "unity"
  | "unreal"
  | "godot"
  | "apk"
  | "csv"
  | "json"
  | "xlsx";

export type Upload = {
  name: string;
  /** Bytes */
  size: number;
  /** 0 to 1 */
  progress: number;
  state: "uploading" | "uploaded" | "installing" | "installed";
};

export type Link = {
  mode: "api" | "stream";
  state: "idle" | "testing" | "failed" | "ok";
  tries: number;
  /** Round trip of the last good test */
  ms?: number;
};

export type Parcel = { state: "waiting" | "shipped" | "arrived" };

export type Item = {
  id: string;
  name: string;
  kind: ItemKind;
  /** The file's format, for an upload */
  format: FormatId | null;
  delivery: Delivery;
  /** The lab it goes to ("" until one is picked) */
  labId: string;
  /** A physical device that is a robot: it needs a lab with a test track */
  robot?: boolean;
  /** Written by the assistant and not reviewed yet */
  drafted?: boolean;
  file?: Upload;
  link?: Link;
  parcel?: Parcel;
};

export const KINDS: Record<ItemKind, { label: string; icon: IconName; formats: FormatId[]; deliveries: Delivery[]; fallback: string }> = {
  software: { label: "Software", icon: "code", formats: ["container", "ros2", "exe"], deliveries: ["upload", "remote"], fallback: "Your software" },
  "ai-model": { label: "AI model", icon: "atom", formats: ["onnx", "pytorch", "tensorflow"], deliveries: ["upload", "remote"], fallback: "Your AI model" },
  twin: { label: "3D model or digital twin", icon: "cube", formats: ["glb", "gltf", "fbx", "obj"], deliveries: ["upload", "remote"], fallback: "Your 3D model" },
  "xr-app": { label: "XR app", icon: "vr", formats: ["openxr", "unity", "unreal", "godot", "apk"], deliveries: ["upload", "remote"], fallback: "Your XR app" },
  data: { label: "Data", icon: "database", formats: ["csv", "json", "xlsx"], deliveries: ["upload", "remote"], fallback: "Your data" },
  device: { label: "Physical device", icon: "chip", formats: [], deliveries: ["ship", "carry"], fallback: "Your device" },
};

export const KIND_ORDER: ItemKind[] = ["software", "ai-model", "twin", "xr-app", "data", "device"];

export const DELIVERY: Record<Delivery, { label: string; icon: IconName; verb: string }> = {
  upload: { label: "Upload", icon: "upload", verb: "Upload to" },
  remote: { label: "Connect remotely", icon: "antenna", verb: "Connects to" },
  ship: { label: "Ship it", icon: "package", verb: "Ship to" },
  carry: { label: "Bring it in person", icon: "people", verb: "Bring to" },
};

/* Formats: those VITEIA labs take, and common ones they don't (with the one
   to convert to) */
export const FORMATS: Record<FormatId, { label: string; plural: string; ext: string[]; to?: FormatId }> = {
  container: { label: "Container image", plural: "container images", ext: ["tar", "oci"] },
  ros2: { label: "ROS 2 package", plural: "ROS 2 packages", ext: [] },
  exe: { label: "Windows installer (.exe)", plural: "Windows installers", ext: ["exe", "msi"], to: "container" },
  onnx: { label: "ONNX (.onnx)", plural: "ONNX models", ext: ["onnx"] },
  pytorch: { label: "PyTorch (.pt)", plural: "PyTorch files", ext: ["pt", "pth"], to: "onnx" },
  tensorflow: { label: "TensorFlow SavedModel", plural: "TensorFlow models", ext: ["pb", "h5", "keras"], to: "onnx" },
  glb: { label: "glTF 2.0 (.glb)", plural: "glTF 2.0 models", ext: ["glb"] },
  gltf: { label: "glTF 2.0 (.gltf)", plural: "glTF 2.0 models", ext: ["gltf"] },
  fbx: { label: "FBX (.fbx)", plural: "FBX files", ext: ["fbx"], to: "glb" },
  obj: { label: "OBJ (.obj)", plural: "OBJ files", ext: ["obj"], to: "glb" },
  openxr: { label: "OpenXR build", plural: "OpenXR builds", ext: [] },
  unity: { label: "Unity project", plural: "Unity projects", ext: ["unitypackage"] },
  unreal: { label: "Unreal project", plural: "Unreal projects", ext: ["uproject"] },
  godot: { label: "Godot project", plural: "Godot projects", ext: ["godot", "pck"] },
  apk: { label: "Android app (.apk)", plural: "Android apps", ext: ["apk"], to: "openxr" },
  csv: { label: "CSV", plural: "CSV files", ext: ["csv"] },
  json: { label: "JSON", plural: "JSON files", ext: ["json"] },
  xlsx: { label: "Excel (.xlsx)", plural: "Excel files", ext: ["xlsx", "xls"], to: "csv" },
};

export const accepted = (f: FormatId) => FORMATS[f].to === undefined;

/** The accepted formats of a kind, in words, as the upload box lists them */
export const ACCEPTS: Record<Exclude<ItemKind, "device">, string> = {
  software: "Container image, or a ROS 2 package for robot software",
  "ai-model": "ONNX (.onnx)",
  twin: "glTF 2.0 (.gltf or .glb)",
  "xr-app": "OpenXR build, or a Unity, Unreal or Godot project",
  data: "CSV or JSON",
};

/** A file's format from its name, among the kind's formats (any format if none fits) */
export function formatOfFile(fileName: string, kind: ItemKind): FormatId | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const own = KINDS[kind].formats.find((f) => FORMATS[f].ext.includes(ext));
  if (own) return own;
  return (Object.keys(FORMATS) as FormatId[]).find((f) => FORMATS[f].ext.includes(ext)) ?? null;
}

/* What each kind of lab takes */
const TAKES: Record<Domain, FormatId[]> = {
  robotics: ["ros2", "container", "onnx", "csv", "json"],
  digital_twin: ["glb", "gltf", "container", "csv", "json"],
  xr: ["openxr", "unity", "unreal", "godot", "glb", "gltf"],
  "5g": ["container", "csv", "json"],
  hpc: ["container", "onnx", "csv", "json"],
  iot: ["container", "csv", "json"],
  simulation: ["ros2", "container", "glb", "gltf", "onnx"],
};

/** The lab's short name, as people say it: "Sofia", "Oulu" */
export const shortName = (lab: Testbed) => lab.location.city;

const hostsRobots = (lab: Testbed) => lab.domains.includes("robotics");
const hostsDevices = (lab: Testbed) => lab.domains.some((d) => d === "robotics" || d === "iot" || d === "5g");

/** Whether a lab can take the item the way it comes */
export function labTakes(lab: Testbed, item: Item): boolean {
  if (item.delivery === "remote") return true;
  if (item.kind === "device") return item.robot ? hostsRobots(lab) : hostsDevices(lab);
  if (!item.format) return true;
  return lab.domains.some((d) => TAKES[d].includes(item.format!));
}

/* The lab the assistant suggests, with its reason: by what the lab is
   good at for this kind of item, among the labs that take it */
const PREFER: Record<ItemKind, [Domain, string][]> = {
  software: [
    ["robotics", "your robot runs there"],
    ["simulation", "it runs the simulator"],
    ["hpc", "it has the compute"],
  ],
  "ai-model": [
    ["robotics", "your robot runs it there"],
    ["hpc", "it has the GPUs"],
  ],
  twin: [
    ["digital_twin", "it runs the digital twin"],
    ["xr", "it has the VR room"],
  ],
  "xr-app": [["xr", "it has the VR room and headsets"]],
  data: [
    ["digital_twin", "it feeds the digital twin"],
    ["iot", "it runs the sensors"],
  ],
  device: [
    ["iot", "it has the sensor bench"],
    ["5g", "it has the 5G network"],
  ],
};

export function suggestLab(given: Item, labs: Testbed[]): { lab: Testbed; reason: string } | null {
  // A format no lab takes: where it goes once converted
  const item = given.delivery === "upload" && given.format && !accepted(given.format) ? { ...given, format: FORMATS[given.format].to! } : given;
  const prefer: [Domain, string][] =
    item.kind === "device" && item.robot ? [["robotics", "it has the test track"]] : PREFER[item.kind];
  const fits = labs.filter((l) => labTakes(l, item));
  for (const [domain, reason] of prefer) {
    const lab = fits.find((l) => l.domains.includes(domain));
    if (lab) return { lab, reason };
  }
  return fits[0] ? { lab: fits[0], reason: "it takes this" } : null;
}

/** What a lab must offer to take an item no lab in the request takes */
export function needOf(item: Item): Domain {
  if (item.kind === "device") return item.robot ? "robotics" : "iot";
  return ({ software: "simulation", "ai-model": "hpc", twin: "digital_twin", "xr-app": "xr", data: "digital_twin" } as const)[item.kind];
}

/** "the inspection robot", "your robot", "the VR training app" */
export function theItem(item: Item): string {
  const n = item.name.trim();
  if (/^your\b/i.test(n)) return `your${n.slice(4)}`;
  const lower = n.length > 1 && n[1] === n[1].toLowerCase() ? n[0].toLowerCase() + n.slice(1) : n;
  return `the ${lower}`;
}

/** What each kind is, in a few words, when the user adds one */
export const KIND_HINT: Record<ItemKind, string> = {
  software: "A container image, or a ROS 2 package for robot software",
  "ai-model": "In ONNX (.onnx)",
  twin: "In glTF 2.0 (.gltf or .glb)",
  "xr-app": "An OpenXR build, or a Unity, Unreal or Godot project",
  data: "CSV or JSON files, or a live data stream",
  device: "A sensor, gateway or prototype, shipped or brought in person",
};

export type Check =
  | { ok: true; text: string }
  | { ok: false; problem: "format" | "lab" | "nolab"; text: string; fix?: { label: string; patch: Partial<Item> } };

/** The assistant's check of one item against its lab */
export function checkItem(item: Item, labs: Testbed[]): Check {
  if (item.delivery === "upload" && item.format && !accepted(item.format)) {
    const to = FORMATS[item.format].to!;
    return {
      ok: false,
      problem: "format",
      text: `${FORMATS[item.format].label} isn't accepted. Convert it to ${FORMATS[to].label}, then upload that.`,
      fix: { label: `I'll convert it to ${FORMATS[to].label.replace(/ \(.*\)$/, "")}`, patch: { format: to, file: undefined, ...(labs.some((l) => l.id === item.labId) ? {} : { labId: suggestLab(item, labs)?.lab.id ?? "" }) } },
    };
  }
  const lab = labs.find((l) => l.id === item.labId);
  if (!lab) {
    const s = suggestLab(item, labs);
    return {
      ok: false,
      problem: "nolab",
      text: s ? `Pick a lab for it. ${s.lab.name} fits: ${s.reason}.` : "Add a lab to your request first.",
      fix: s ? { label: `Send it to ${shortName(s.lab)}`, patch: { labId: s.lab.id } } : undefined,
    };
  }
  if (!labTakes(lab, item)) {
    const better = suggestLab(item, labs.filter((l) => l.id !== lab.id && labTakes(l, item)));
    const what = item.kind === "device" ? (item.robot ? "physical robots" : "physical devices") : FORMATS[item.format!].plural;
    return {
      ok: false,
      problem: "lab",
      text: better
        ? `${shortName(lab)} can't host ${what}, send it to ${shortName(better.lab)} instead.`
        : `${shortName(lab)} can't host ${what}, and no other lab in your request can. Add one that can.`,
      fix: better ? { label: `Send it to ${shortName(better.lab)}`, patch: { labId: better.lab.id } } : undefined,
    };
  }
  const at = shortName(lab);
  switch (item.delivery) {
    case "remote":
      return { ok: true, text: `${at} takes ${item.link?.mode === "stream" ? "live data streams" : "remote connections over its API"}` };
    case "ship":
    case "carry":
      return { ok: true, text: item.robot ? `${at} can host your robot on its test track` : `${at} can host your device` };
    case "upload":
      return { ok: true, text: item.format ? `${at} accepts ${FORMATS[item.format].plural}` : `${at} takes ${KINDS[item.kind].label.toLowerCase()}` };
  }
}

/* Dates: a parcel has to arrive 3 days before the test; the reminder comes
   3 days before that */
function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const arriveBy = (testDay: string) => shift(testDay, -3);
export const remindOn = (testDay: string) => shift(testDay, -6);

/* Where a parcel goes: the lab's goods reception (written here; the API has
   no addresses) */
const STREET: Record<string, string> = {
  "tb-sofia-robotics": "Tsarigradsko Shose 125, 1784",
  "tb-oulu-5g-xr": "Erkki Koiso-Kanttilan katu 3, 90570",
  "tb-athens-xr": "Patision 42, 106 82",
  "tb-stuttgart-vr": "Nobelstraße 12, 70569",
  "tb-limerick-hpc": "Plassey Park Road, V94",
  "tb-lisbon-iot": "Avenida Rovisco Pais 1, 1049-001",
  "tb-milan-factory": "Via Lambruschini 4, 20156",
  "tb-naples-robotics": "Via Claudio 21, 80125",
  "tb-nicosia-xr": "Kallipoleos 75, 1678",
  "tb-berlin-5g": "Einsteinufer 37, 10587",
};

export function addressOf(lab: Testbed, countryName: (c: string) => string): string[] {
  return [`${lab.name}, goods reception`, STREET[lab.id] ?? "Main entrance", `${lab.location.city}, ${countryName(lab.location.country)}`];
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/* Readiness for test day, per item */
export type Readiness = { state: "ready" | "busy" | "todo" | "failed"; text: string; detail?: string };

export function readinessOf(item: Item, labs: Testbed[], testDay: string): Readiness {
  const lab = labs.find((l) => l.id === item.labId);
  const at = lab ? shortName(lab) : "the lab";
  const check = checkItem(item, labs);
  if (!check.ok) return { state: "failed", text: item.name, detail: check.text };
  switch (item.delivery) {
    case "upload": {
      const f = item.file;
      if (!f) return { state: "todo", text: `Upload ${theItem(item)}`, detail: `Not uploaded yet · ${at} installs it once it's in` };
      if (f.state === "uploading") return { state: "busy", text: `Uploading ${theItem(item)}`, detail: `${Math.round(f.progress * 100)} %` };
      if (f.state === "installed") return { state: "ready", text: `${item.name} uploaded and installed`, detail: `At ${at} · ${f.name}` };
      return { state: "busy", text: `Installing ${theItem(item)} at ${at}`, detail: f.name };
    }
    case "remote": {
      const l = item.link;
      if (l?.state === "ok") return { state: "ready", text: `${item.name}: connection tested`, detail: `Reaches ${at} · ${l.ms} ms round trip` };
      if (l?.state === "testing") return { state: "busy", text: `Testing the connection to ${at}`, detail: item.name };
      if (l?.state === "failed")
        return { state: "failed", text: `${item.name}: connection test failed`, detail: `${at} heard nothing from your side yet` };
      return { state: "todo", text: `Test the connection of ${theItem(item)}`, detail: `It stays at your company and connects to ${at}` };
    }
    case "ship": {
      const p = item.parcel?.state ?? "waiting";
      if (p === "arrived") return { state: "ready", text: `${item.name} arrived at ${at}`, detail: `${at} checked it in` };
      if (p === "shipped") return { state: "busy", text: `${cap(theItem(item))} is on its way to ${at}`, detail: `Arrive by ${shortDay(arriveBy(testDay))}` };
      return { state: "todo", text: `Ship ${theItem(item)} to ${at}`, detail: `Arrive by ${shortDay(arriveBy(testDay))}` };
    }
    case "carry": {
      if (item.parcel?.state === "arrived") return { state: "ready", text: `${item.name} checked in at ${at}`, detail: "Brought in person" };
      if (item.parcel?.state === "shipped") return { state: "busy", text: `Checking ${theItem(item)} in at ${at}`, detail: "At reception" };
      return { state: "todo", text: `Bring ${theItem(item)} to ${at}`, detail: `On ${shortDay(testDay)}, by 08:30 at reception` };
    }
  }
}

/** A new item of a kind: its usual format and way to travel, at the suggested lab */
export function newItem(id: string, kind: ItemKind, labs: Testbed[], over: Partial<Item> = {}): Item {
  const k = KINDS[kind];
  const item: Item = {
    id,
    name: k.fallback,
    kind,
    format: k.formats[0] ?? null,
    delivery: k.deliveries[0],
    labId: "",
    ...over,
  };
  if (item.delivery === "remote" && !item.link) item.link = { mode: kind === "data" ? "stream" : "api", state: "idle", tries: 0 };
  if ((item.delivery === "ship" || item.delivery === "carry") && !item.parcel) item.parcel = { state: "waiting" };
  if (!item.labId) item.labId = suggestLab(item, labs)?.lab.id ?? "";
  return item;
}

/** Items whose lab left the request (or that have none) go to the suggested lab */
export function placeItems(items: Item[], labs: Testbed[]): Item[] {
  return items.map((i) => (labs.some((l) => l.id === i.labId) ? i : { ...i, labId: suggestLab(i, labs)?.lab.id ?? "" }));
}

/** A change of how it travels: the state that goes with it */
export function withDelivery(item: Item, delivery: Delivery): Item {
  const next: Item = { ...item, delivery };
  if (delivery === "remote") next.link = item.link ?? { mode: item.kind === "data" ? "stream" : "api", state: "idle", tries: 0 };
  if (delivery === "ship" || delivery === "carry") next.parcel = item.parcel ?? { state: "waiting" };
  return next;
}

/** A change of kind: its usual format and way to travel */
export function withKind(item: Item, kind: ItemKind): Item {
  const k = KINDS[kind];
  const named = item.name === KINDS[item.kind].fallback ? k.fallback : item.name;
  const delivery = k.deliveries.includes(item.delivery) ? item.delivery : k.deliveries[0];
  return withDelivery({ ...item, kind, name: named, format: k.formats[0] ?? null, file: undefined, robot: kind === "device" ? item.robot : undefined }, delivery);
}

/* "my drone, and its flight software as a ROS 2 package": the items the
   assistant hears in the user's own words (keyword rules, no LLM) */
export function itemsFrom(text: string, makeId: () => string, labs: Testbed[]): Item[] {
  const t = text.toLowerCase();
  const remote = /\b(remote(ly)?|stays?|api|stream(s|ing)?|connects?|cloud|our servers?|on[- ]prem)\b/.test(t);
  const carry = /\b(in person|bring (it|them) (myself|ourselves)|carry|hand[- ]deliver)\b/.test(t);
  const out: Item[] = [];
  const add = (kind: ItemKind, over: Partial<Item>) => {
    const delivery: Delivery = kind === "device" ? (carry ? "carry" : "ship") : remote && over.delivery !== "upload" ? "remote" : "upload";
    out.push(newItem(makeId(), kind, labs, { drafted: true, delivery, ...over }));
  };

  const robot = t.match(/\b(robot|drone|cobot|rover|quadruped|arm)\b/);
  if (robot) add("device", { name: `Your ${robot[1]}`, robot: true });
  else if (/\b(sensors?|gateway|device|hardware|prototype|board)\b/.test(t)) add("device", { name: /gateway/.test(t) ? "Your gateway" : /sensor/.test(t) ? "Your sensors" : "Your device" });

  if (/\bros ?2\b/.test(t)) add("software", { name: robot ? `${robot[1][0].toUpperCase()}${robot[1].slice(1)} software` : "Robot software", format: "ros2" });
  else if (/\b(container|docker)\b/.test(t)) add("software", { name: "Your software", format: "container" });
  else if (/\b(software|controller|firmware|service|backend)\b/.test(t)) add("software", { name: /firmware/.test(t) ? "Your firmware" : "Your software", format: /\.exe|installer|windows/.test(t) ? "exe" : "container" });

  if (/\b(ai|ml|neural|detection|vision|onnx|pytorch|tensorflow)\b.*\bmodel\b|\bmodel\b.*\b(onnx|pytorch|tensorflow)\b|\.pt\b|\bonnx\b/.test(t)) {
    add("ai-model", { name: /detect/.test(t) ? "Detection model" : "Your AI model", format: /pytorch|\.pt\b/.test(t) ? "pytorch" : /tensorflow/.test(t) ? "tensorflow" : "onnx" });
  }
  if (/\b(twin|3d|cad|bim|glb|gltf|fbx|obj|site model|point cloud)\b/.test(t)) {
    add("twin", { name: /site/.test(t) ? "Site model" : "Your 3D model", format: /fbx/.test(t) ? "fbx" : /\bobj\b/.test(t) ? "obj" : /gltf/.test(t) ? "gltf" : "glb", delivery: "upload" });
  }
  if (/\b(vr|xr|ar) app|\b(unity|unreal|godot|openxr|apk)\b/.test(t)) {
    add("xr-app", { name: "Your XR app", format: /unreal/.test(t) ? "unreal" : /godot/.test(t) ? "godot" : /openxr/.test(t) ? "openxr" : /apk/.test(t) ? "apk" : "unity" });
  }
  if (/\b(data|dataset|csv|json|excel|xlsx|recordings|logs)\b/.test(t)) {
    add("data", { name: "Your data", format: /excel|xlsx/.test(t) ? "xlsx" : /json/.test(t) ? "json" : "csv" });
  }
  return out;
}

/** "3 things · 1 to ship, 2 to upload" */
export function bringSummary(items: Item[]): string {
  const n = (d: Delivery[]) => items.filter((i) => d.includes(i.delivery)).length;
  const parts = [
    n(["upload"]) && `${n(["upload"])} to upload`,
    n(["remote"]) && `${n(["remote"])} connected remotely`,
    n(["ship", "carry"]) && `${n(["ship", "carry"])} to ship or bring`,
  ].filter(Boolean);
  return `${items.length} ${items.length === 1 ? "thing" : "things"} · ${parts.join(", ")}`;
}

/** The answer in the user's words, for the conversation */
export function bringAnswer(items: Item[], labs: Testbed[]): string {
  if (items.length === 0) return "Nothing, the labs provide everything.";
  const at = (i: Item) => {
    const lab = labs.find((l) => l.id === i.labId);
    return lab ? ` to ${shortName(lab)}` : "";
  };
  const how: Record<Delivery, string> = { upload: "uploaded", remote: "connected remotely", ship: "shipped", carry: "brought in person" };
  const list = items.map((i) => `${i.name} ${how[i.delivery]}${at(i)}`);
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}.` : `${list[0]}.`;
}

export const itemIcon = (i: Item): IconName => (i.kind === "device" && i.robot ? "robot" : KINDS[i.kind].icon);

/** The file types the picker offers for an item */
export const acceptOf = (i: Item) =>
  KINDS[i.kind].formats.flatMap((f) => FORMATS[f].ext.map((e) => `.${e}`)).concat([".zip", ".tar", ".gz"]).join(",");

/** Everything at the labs: the test can start */
export const allReady = (items: Item[], labs: Testbed[], testDay: string) =>
  items.every((i) => readinessOf(i, labs, testDay).state === "ready");

/* A sample file per kind: the simulated upload of a button press (the
   checklist, the director) */
const SAMPLE: Record<ItemKind, { name: string; size: number }> = {
  software: { name: "fleet-control.tar", size: 412_000_000 },
  "ai-model": { name: "crack_detector.onnx", size: 96_000_000 },
  twin: { name: SITE_MODEL.fileName, size: 182_000_000 },
  "xr-app": { name: "training_app.unitypackage", size: 640_000_000 },
  data: { name: "scenarios.json", size: 4_000_000 },
  device: { name: "device.bin", size: 1_000_000 },
};

export const sampleFile = (item: Item) =>
  item.kind === "software" && item.format === "ros2" ? { name: "ros2_ws.tar.gz", size: 38_000_000 } : SAMPLE[item.kind];
