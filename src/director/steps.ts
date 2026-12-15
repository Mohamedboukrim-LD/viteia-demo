import { forgetMapCamera } from "../components/euMapLoad";
import { useDemoStore } from "../store/demoStore";

/* Every scene is a route. Each press of the space bar runs the next step of the
   current scene; the last step of a scene navigates to the next route.
   Steps live here, not in components, so the recording order is in one place. */

export type Step = {
  label: string;
  run: (navigate: (to: string) => void) => void;
};

export const SCENE_ORDER = ["/signin", "/projects", "/catalog", "/request", "/twin", "/results"] as const;

/* What the sign-in buttons do: POST /auth/token, GET /auth/me, then the
   projects. A refused token stays on the sign-in screen, which shows it. */
export function enterAfterSignIn(navigate: (to: string) => void): void {
  useDemoStore
    .getState()
    .signIn()
    .then(() => navigate("/projects"))
    .catch(() => undefined);
}

export const steps: Record<string, Step[]> = {
  "/signin": [
    {
      label: "Sign in with EU-ID / national eID (POST /auth/token, GET /auth/me)",
      run: enterAfterSignIn,
    },
  ],
  "/projects": [
    {
      label: "Open the tunnel inspection project",
      // Discover opens with its flight in, as from the project card
      run: (navigate) => {
        forgetMapCamera();
        navigate("/catalog");
      },
    },
  ],
  "/catalog": [
    {
      label: "Show the light theme",
      run: () => useDemoStore.getState().setTheme("light"),
    },
    {
      label: "Back to the dark theme",
      run: () => useDemoStore.getState().setTheme("dark"),
    },
    {
      label: "Filter: digital twin",
      run: () => useDemoStore.getState().setDomains(["digital_twin"]),
    },
    {
      label: "Filter: digital twin + robotics",
      run: () => useDemoStore.getState().setDomains(["digital_twin", "robotics"]),
    },
    {
      label: "Open the photo card of Sofia Robotics Lab",
      run: () => useDemoStore.getState().setSelectedTestbedId("tb-sofia-robotics"),
    },
    {
      label: "Go to the request scene",
      run: (navigate) => navigate("/request"),
    },
  ],
  "/request": [
    {
      label: "Type the request",
      run: () => useDemoStore.getState().setRequestPhase("typing"),
    },
    {
      label: "Assistant proposes two testbeds",
      run: () => useDemoStore.getState().setRequestPhase("proposed"),
    },
    {
      label: "Book the resources (POST /bookings)",
      run: () => useDemoStore.getState().setRequestPhase("booking"),
    },
    {
      label: "Upload the site model, create and start the experiment (POST /assets, /experiments, /start)",
      run: () => useDemoStore.getState().setRequestPhase("uploading"),
    },
    {
      label: "Go to the digital twin",
      run: (navigate) => navigate("/twin"),
    },
  ],
  "/twin": [
    {
      label: "Inject an obstacle in the tunnel (POST /events)",
      run: () => useDemoStore.getState().setTwinPhase("event"),
    },
    {
      label: "Stop the experiment (POST /stop)",
      run: () => useDemoStore.getState().setTwinPhase("stopping"),
    },
    {
      label: "Go to the results",
      run: (navigate) => navigate("/results"),
    },
  ],
  "/results": [
    {
      label: "Show the API documentation",
      run: () => useDemoStore.getState().setShowDocs(true),
    },
  ],
};
