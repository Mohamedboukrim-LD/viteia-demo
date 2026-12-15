import { continueToBooking, directorAnswerAll, directorDescribe, directorReadyAll } from "../plan/actions";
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
      // As "Continue" on its card: the project opens, with its own filters,
      // and Discover opens with its flight in
      run: (navigate) => {
        useDemoStore.getState().openScriptedProject();
        forgetMapCamera();
        navigate("/catalog");
      },
    },
  ],
  "/catalog": [
    {
      label: "Show the dark theme",
      run: () => useDemoStore.getState().setTheme("dark"),
    },
    {
      label: "Back to the light theme",
      run: () => useDemoStore.getState().setTheme("light"),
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
      label: "Add Sofia Robotics Lab and Oulu 5G/XR Lab to the request",
      run: () => {
        const demo = useDemoStore.getState();
        for (const id of ["tb-sofia-robotics", "tb-oulu-5g-xr"]) {
          if (!useDemoStore.getState().requestLabIds.includes(id)) demo.toggleRequestLab(id);
        }
      },
    },
    {
      label: "Go to the request scene",
      run: (navigate) => navigate("/request"),
    },
  ],
  "/request": [
    {
      label: "Describe the test to the assistant: it drafts the plan",
      run: () => directorDescribe(),
    },
    {
      label: "Answer the assistant's questions with its suggestions, then see the summary",
      run: () => directorAnswerAll(),
    },
    {
      label: "Continue to booking",
      run: () => continueToBooking(),
    },
    {
      label: "Book the resources (POST /bookings)",
      run: () => useDemoStore.getState().setRequestPhase("booking"),
    },
    {
      label: "Get everything ready for test day: upload, test the connection, ship the robot (simulated)",
      run: () => directorReadyAll(),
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
