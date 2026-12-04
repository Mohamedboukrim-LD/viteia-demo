import { useEffect } from "react";
import { errorMessage } from "../api/client";
import { failureMessage, isTransitional } from "../api/settle";
import { useDemoStore } from "./demoStore";

/* A scene that shows the experiment follows its `starting` or `stopping` to
   the end: it joins the reading an earlier scene started if that one is still
   out, or reads again if it gave up. `report` gets a failed start or stop, or
   a reading that gave up.

   Not cancelled on cleanup: settling changes the stored experiment, which
   runs the cleanup before the result arrives here, and a failure must still
   be shown. `report` is a state setter, harmless once the scene is gone. */
export function useSettledExperiment(report: (message: string) => void): void {
  const experiment = useDemoStore((s) => s.experiment);
  const settleExperiment = useDemoStore((s) => s.settleExperiment);

  useEffect(() => {
    if (!experiment || !isTransitional(experiment.status)) return;
    settleExperiment(experiment)
      .then((settled) => {
        const failure = failureMessage(settled);
        if (failure) report(failure);
      })
      .catch((e: unknown) => report(errorMessage(e)));
  }, [experiment, settleExperiment, report]);
}
