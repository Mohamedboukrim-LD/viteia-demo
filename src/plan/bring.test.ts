import { describe, expect, it } from "vitest";
import type { Domain, Testbed } from "../api/client";
import { setupFor } from "./assistant";
import { allReady, arriveBy, checkItem, itemsFrom, newItem, placeItems, readinessOf, suggestLab, theItem, type Item } from "./bring";
import { combine, questionFor } from "./questions";
import { ROBOT_INSPECTION } from "./templates";

const lab = (id: string, city: string, domains: Domain[]): Testbed =>
  ({ id, name: `${city} lab`, operator: "x", location: { country: "DE", city }, domains, status: "online", engines: [], qos: {} }) as unknown as Testbed;

const SOFIA = lab("tb-sofia-robotics", "Sofia", ["robotics", "digital_twin", "iot"]);
const OULU = lab("tb-oulu-5g-xr", "Oulu", ["5g", "xr"]);
const STUTTGART = lab("tb-stuttgart-vr", "Stuttgart", ["xr", "digital_twin"]);
const LABS = [SOFIA, OULU];

let n = 0;
const id = () => `item-${n++}`;
const robot = (over: Partial<Item> = {}) => newItem(id(), "device", LABS, { name: "Your robot", robot: true, delivery: "ship", ...over });

describe("what the user brings", () => {
  it("suggests the lab that can take each thing, with why", () => {
    expect(suggestLab(robot(), LABS)).toMatchObject({ lab: SOFIA, reason: "it has the test track" });
    expect(suggestLab(newItem(id(), "xr-app", LABS), LABS)).toMatchObject({ lab: OULU });
    // No lab in the request can host a robot: no suggestion rather than a wrong one
    expect(suggestLab(robot(), [OULU, STUTTGART])).toBeNull();
  });

  it("checks each thing against its lab", () => {
    expect(checkItem(newItem(id(), "software", LABS, { format: "ros2", labId: SOFIA.id }), LABS)).toEqual({
      ok: true,
      text: "Sofia accepts ROS 2 packages",
    });
    const atOulu = checkItem(robot({ labId: OULU.id }), LABS);
    expect(atOulu).toMatchObject({ ok: false, problem: "lab", text: "Oulu can't host physical robots, send it to Sofia instead." });
    expect("fix" in atOulu && atOulu.fix?.patch).toEqual({ labId: SOFIA.id });
  });

  it("says which format to convert to", () => {
    const check = checkItem(newItem(id(), "ai-model", LABS, { format: "pytorch" }), LABS);
    expect(check).toMatchObject({ ok: false, problem: "format", text: "PyTorch (.pt) isn't accepted. Convert it to ONNX (.onnx), then upload that." });
  });

  it("hears the things in the user's own words, drafted", () => {
    const items = itemsFrom("my drone, and its flight software as a ROS 2 package", id, LABS);
    expect(items.map((i) => [i.kind, i.name, i.format, i.delivery, i.labId, i.drafted])).toEqual([
      ["device", "Your drone", null, "ship", SOFIA.id, true],
      ["software", "Drone software", "ros2", "upload", SOFIA.id, true],
    ]);
    expect(itemsFrom("our model in PyTorch stays on our servers and streams over the API", id, LABS)[0]).toMatchObject({
      kind: "ai-model",
      format: "pytorch",
      delivery: "remote",
    });
  });

  it("moves things whose lab left the request", () => {
    const items = placeItems([robot({ labId: "tb-gone" })], LABS);
    expect(items[0].labId).toBe(SOFIA.id);
  });

  it("is ready for test day only when every thing is", () => {
    const day = "2027-02-03";
    expect(arriveBy(day)).toBe("2027-01-31");
    const r = robot({ labId: SOFIA.id });
    expect(readinessOf(r, LABS, day)).toMatchObject({ state: "todo", detail: "Arrive by 31 Jan" });
    const arrived = { ...r, parcel: { state: "arrived" as const } };
    expect(readinessOf(arrived, LABS, day)).toMatchObject({ state: "ready", text: "Your robot arrived at Sofia" });
    const failed = newItem(id(), "software", LABS, { delivery: "remote", labId: SOFIA.id });
    failed.link = { mode: "api", state: "failed", tries: 1 };
    expect(readinessOf(failed, LABS, day).state).toBe("failed");
    expect(allReady([arrived], LABS, day)).toBe(true);
    expect(allReady([arrived, failed], LABS, day)).toBe(false);
  });

  it("names a thing in a sentence", () => {
    expect(theItem(robot())).toBe("your robot");
    expect(theItem({ ...robot(), name: "Inspection robot" })).toBe("the inspection robot");
    expect(theItem({ ...robot(), name: "VR training app" })).toBe("the VR training app");
  });
});

describe("the questions about what the user brings", () => {
  const ctx = { labs: LABS, catalogue: [SOFIA, OULU, STUTTGART] };
  const plan = () => {
    const built = ROBOT_INSPECTION.build();
    return { ...built, labs: setupFor(LABS, built.needs), bring: placeItems(built.bring, LABS) };
  };

  it("first asks what, with the drafted things ticked and kinds to add", () => {
    const p = plan();
    const q = questionFor("bring", p, ctx);
    expect(q.multi).toBe(true);
    expect(q.picked).toEqual(p.bring.map((i) => i.id));
    expect(q.options.map((o) => o.id)).toContain("new-xr-app");
    const patch = combine(q, [p.bring[0].id, "new-data"], p);
    expect(patch.bring?.map((i) => i.kind)).toEqual(["device", "data"]);
  });

  it("then asks how each thing gets there, the suggested lab first", () => {
    const p = plan();
    const r = p.bring.find((i) => i.robot)!;
    const q = questionFor(`item:${r.id}`, p, ctx);
    expect(q.text).toBe("How should the inspection robot get there?");
    expect(q.options[0]).toMatchObject({ label: "Ship it to Sofia lab", suggested: true });
    expect(q.options.find((o) => o.label === "Ship it to Oulu lab")?.warn).toBe("Oulu can't host physical robots, send it to Sofia instead.");
    expect(q.options[q.options.length - 1]).toMatchObject({ id: "drop", item: { id: r.id, remove: true } });
  });

  it("offers to convert a format the labs don't take", () => {
    const p = plan();
    const model = p.bring.find((i) => i.kind === "ai-model")!;
    model.format = "pytorch";
    const q = questionFor(`item:${model.id}`, p, ctx);
    expect(q.note?.tone).toBe("warn");
    expect(q.options[0]).toMatchObject({ label: "Convert it to ONNX and upload it to Sofia lab", item: { patch: { format: "onnx" } } });
  });

  it("offers a lab to add when none in the request can take it", () => {
    const p = { ...plan(), bring: [robot({ labId: "" })] };
    const q = questionFor(`item:${p.bring[0].id}`, p, { labs: [OULU], catalogue: [SOFIA, OULU] });
    expect(q.options[0]).toMatchObject({ label: "Add Sofia lab and ship it there", effect: { kind: "add-lab", labId: SOFIA.id } });
  });
});
