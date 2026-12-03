import { afterEach, describe, expect, it, vi } from "vitest";
import { useDemoStore } from "../store/demoStore";
import { SCENE_ORDER, steps } from "./steps";

afterEach(() => {
  vi.restoreAllMocks();
  useDemoStore.getState().reset();
});

describe("sign-in scene", () => {
  it("comes first, so R goes back to it", () => {
    expect(SCENE_ORDER[0]).toBe("/signin");
    expect(steps["/signin"]).toHaveLength(1);
  });

  it("presses the button: signs in, then goes to the catalogue", async () => {
    const signIn = vi.fn(() => Promise.resolve());
    useDemoStore.setState({ signIn });
    const navigate = vi.fn();
    steps["/signin"][0].run(navigate);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith("/catalog"));
    expect(signIn).toHaveBeenCalledOnce();
  });

  it("stays on the sign-in screen when the sign-in is refused", async () => {
    const signIn = vi.fn(() => Promise.reject(new Error("401")));
    useDemoStore.setState({ signIn });
    const navigate = vi.fn();
    steps["/signin"][0].run(navigate);
    await new Promise((r) => setTimeout(r, 0));
    expect(navigate).not.toHaveBeenCalled();
  });
});
