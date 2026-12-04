import { describe, expect, it } from "vitest";
import { OBSTACLE_EVENT, OBSTACLE_PLACE, obstacleInjectedMessage } from "./proposal";

describe("obstacle event", () => {
  it("carries a position, not a place name", () => {
    expect(OBSTACLE_EVENT.payload).not.toHaveProperty("location");
    expect(OBSTACLE_EVENT.payload?.position).toEqual({ x: 10.5, y: 0, z: -1 });
  });

  it("is announced with the scripted place and the acknowledged event id", () => {
    const message = obstacleInjectedMessage("ev-0007");
    expect(message).toBe("Obstacle injected at the tunnel entrance (ev-0007)");
    expect(message).toContain(OBSTACLE_PLACE);
    expect(message).not.toContain("undefined");
  });
});
