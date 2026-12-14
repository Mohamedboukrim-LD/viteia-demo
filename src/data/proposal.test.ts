import { describe, expect, it } from "vitest";
import type { Domain, Testbed } from "../api/client";
import { ASSISTANT_LEAD, ASSISTANT_REPLY, OBSTACLE_AHEAD, OBSTACLE_PLACE, assistantFor, obstacleAhead, obstacleEvent, obstacleInjectedMessage } from "./proposal";

describe("obstacle event", () => {
  it("carries a position, not a place name", () => {
    const event = obstacleEvent({ x: 1, y: 0, z: 0 });
    expect(event.payload).not.toHaveProperty("location");
    expect(event.payload?.position).toEqual({ x: 1, y: 0, z: 0 });
  });

  it("lands on the route, ahead of the robot", () => {
    expect(obstacleAhead({ x: -3 })).toEqual({ x: -3 + OBSTACLE_AHEAD, y: 0, z: 0 });
    // before the first sample, and near the tunnel, it stays on the route
    expect(obstacleAhead(null).x).toBe(-12 + OBSTACLE_AHEAD);
    expect(obstacleAhead({ x: 10 }).x).toBe(10);
  });

  it("is announced with the scripted place and the acknowledged event id", () => {
    const message = obstacleInjectedMessage("ev-0007");
    expect(message).toBe("Obstacle placed on the route ahead of the robot (ev-0007)");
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
