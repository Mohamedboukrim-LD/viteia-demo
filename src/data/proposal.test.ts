import { describe, expect, it } from "vitest";
import type { Domain, Testbed } from "../api/client";
import {
  ASSISTANT_LEAD,
  ASSISTANT_REPLY,
  OBSTACLE_EVENT,
  OBSTACLE_PLACE,
  OBSTACLE_POSITION,
  PROPOSAL,
  assistantFor,
  headsetsBooked,
  obstacleInjectedMessage,
} from "./proposal";

describe("headsets booked", () => {
  it("are the two XR headsets the scripted assistant offers", () => {
    expect(headsetsBooked(PROPOSAL)).toBe(2);
    expect(ASSISTANT_REPLY).toContain("two headsets");
  });

  it("are counted from the booking, not the script", () => {
    const noVr = { ...PROPOSAL, resources: PROPOSAL.resources.filter((r) => r.capabilityId !== "cap-xr-headset") };
    expect(headsetsBooked(noVr)).toBe(0);
    const otherLab = { ...PROPOSAL, resources: [{ testbedId: "tb-stuttgart-vr", capabilityId: "cap-stuttgart-vr-xr", quantity: 3 }] };
    expect(headsetsBooked(otherLab)).toBe(3);
  });
});

describe("obstacle event", () => {
  it("carries a position, not a place name", () => {
    expect(OBSTACLE_EVENT.payload).not.toHaveProperty("location");
    expect(OBSTACLE_EVENT.payload?.position).toEqual({ x: 10.5, y: 0, z: 0 });
  });

  it("lands on the robot's route, before the tunnel mouth (11 m)", () => {
    expect(OBSTACLE_POSITION.z).toBe(0);
    expect(OBSTACLE_POSITION.x).toBeLessThan(11);
  });

  it("is announced with the scripted place and the acknowledged event id", () => {
    const message = obstacleInjectedMessage("ev-0007");
    expect(message).toBe("Obstacle placed at the tunnel entrance (ev-0007)");
    expect(message).toContain(OBSTACLE_PLACE);
    expect(message).not.toContain("undefined");
  });
});

const lab = (id: string, name: string, domains: Domain[]) => ({ id, name, domains }) as Testbed;
const sofia = lab("tb-sofia-robotics", "Sofia Robotics Lab", ["digital_twin", "robotics"]);
const oulu = lab("tb-oulu-5g-xr", "Oulu 5G/XR Lab", ["5g", "xr"]);
const athens = lab("tb-athens-xr", "Athens Immersive Lab", ["xr", "simulation"]);
const milan = lab("tb-milan-factory", "Milan Factory Cell", ["robotics"]);
const catalogue = [sofia, oulu, athens, milan];

describe("assistant answer from the labs picked in Discover", () => {
  it("is the scripted answer when no lab was picked", () => {
    expect(assistantFor([], catalogue)).toEqual({ lead: ASSISTANT_LEAD, reply: ASSISTANT_REPLY });
  });

  it("says so when both labs of the plan were picked", () => {
    const { lead, reply } = assistantFor([sofia, oulu], catalogue);
    expect(lead).toBe("Good news: the labs you picked can run this together.");
    expect(reply).toMatch(/^Both labs you picked fit this test\./);
    expect(reply).not.toContain("not needed");
  });

  it("names a pick that is not needed next to the two that fit", () => {
    expect(assistantFor([sofia, oulu, athens], catalogue).reply).toContain("Athens Immersive Lab is not needed.");
  });

  it("keeps the pick that fits and adds the lab that is missing, with what it adds", () => {
    const { lead, reply } = assistantFor([sofia], catalogue);
    expect(lead).toBe(ASSISTANT_LEAD);
    expect(reply).toContain("I kept Sofia Robotics Lab from your picks and added Oulu 5G/XR Lab for 5G and XR.");
  });

  it("explains what the picks offer and what the test also needs, when none fits", () => {
    const { lead, reply } = assistantFor([milan], catalogue);
    expect(lead).toBe("Good news: two other labs can run this together.");
    expect(reply).toContain("Milan Factory Cell offers robotics, but this test also needs a digital twin, 5G and XR. So I chose two other labs.");
  });

  it("uses the plural for several picks that do not fit", () => {
    expect(assistantFor([athens, milan], catalogue).reply).toContain("Athens Immersive Lab and Milan Factory Cell offer");
  });

  it("always ends with the scripted detail, so the plan and the text agree", () => {
    for (const picks of [[sofia], [oulu], [athens], [sofia, oulu, athens]]) {
      expect(assistantFor(picks, catalogue).reply).toContain("Sofia Robotics Lab provides a quadruped inspection robot");
    }
  });
});
