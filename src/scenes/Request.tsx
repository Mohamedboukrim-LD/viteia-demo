import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { api, errorMessage, type Testbed } from "../api/client";
import { tracked } from "../api/log";
import { failureMessage } from "../api/settle";
import { PlanChat } from "../components/plan/PlanChat";
import { BringChecklist, BringLines } from "../components/plan/BringReady";
import { allReady } from "../plan/bring";
import { Crumbs, type Crumb } from "../components/plan/Crumbs";
import { PlanStart } from "../components/plan/PlanStart";
import { TestPlan } from "../components/TestPlan";
import { twinSceneModule } from "../components/lazy";
import { EXPERIMENT_REQUEST, PROPOSAL, SITE_MODEL } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { duration, totalSeconds } from "../plan/model";
import { usePlanStore } from "../store/planStore";
import "./Request.css";

export function Request() {
  const phase = useDemoStore((s) => s.requestPhase);
  const setPhase = useDemoStore((s) => s.setRequestPhase);
  const proposal = useDemoStore((s) => s.proposal);
  const setProposal = useDemoStore((s) => s.setProposal);
  const booking = useDemoStore((s) => s.booking);
  const setBooking = useDemoStore((s) => s.setBooking);
  const asset = useDemoStore((s) => s.asset);
  const setAsset = useDemoStore((s) => s.setAsset);
  const experiment = useDemoStore((s) => s.experiment);
  const setExperiment = useDemoStore((s) => s.setExperiment);
  const settleExperiment = useDemoStore((s) => s.settleExperiment);
  const testbeds = useDemoStore((s) => s.testbeds);
  const catalogueLoaded = testbeds.length > 0;
  const loadTestbeds = useDemoStore((s) => s.loadTestbeds);
  const requestLabIds = useDemoStore((s) => s.requestLabIds);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  // Book follows Discover: opened with no lab in the request (a typed URL),
  // it sends the user back to pick one. Checked once, on arrival.
  const [noLabs] = useState(() => useDemoStore.getState().requestPhase === "idle" && useDemoStore.getState().requestLabIds.length === 0);

  // The labs picked in Discover: shown here, and the assistant starts from them
  const picks = useMemo(
    () => requestLabIds.map((id) => testbeds.find((t) => t.id === id)).filter((t): t is Testbed => t !== undefined),
    [requestLabIds, testbeds],
  );

  // Scene opened directly (not from scene 1): load the catalogue for names.
  // Logged like every call, so the API panel shows it before the booking.
  useEffect(() => {
    if (!catalogueLoaded) loadTestbeds().catch(() => undefined);
  }, [catalogueLoaded, loadTestbeds]);

  // The 3D scene of scene 3 downloads while this scene plays. A failure here
  // is ignored: scene 3 asks again and shows its own fallback.
  useEffect(() => {
    twinSceneModule.preload().catch(() => undefined);
  }, []);

  // Phase "proposed": the scripted assistant answer becomes the booking request.
  useEffect(() => {
    if (phase === "proposed" && !proposal) setProposal(PROPOSAL);
  }, [phase, proposal, setProposal]);

  // Phase "booking": POST /bookings.
  useEffect(() => {
    if (phase !== "booking" || !proposal) return;
    let cancelled = false;
    tracked({ method: "POST", path: "/bookings", request: proposal }, 201, () => api.createBooking(proposal))
      .then((b) => {
        if (cancelled) return;
        setBooking(b);
        setPhase("booked");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(errorMessage(e));
        setPhase("proposed");
      });
    return () => {
      cancelled = true;
    };
  }, [phase, proposal, setBooking, setPhase]);

  // Phase "uploading": POST /assets with the site model (multipart).
  useEffect(() => {
    if (phase !== "uploading") return;
    let cancelled = false;
    const file = new File([new Uint8Array(16)], SITE_MODEL.fileName, { type: "model/gltf-binary" });
    const shown = { file: SITE_MODEL.fileName, contentType: file.type, name: SITE_MODEL.name, visibility: SITE_MODEL.visibility };
    tracked({ method: "POST", path: "/assets", request: shown }, 201, () =>
      api.uploadAsset(file, { name: SITE_MODEL.name, visibility: SITE_MODEL.visibility, description: SITE_MODEL.description }),
    )
      .then((a) => {
        if (cancelled) return;
        setAsset(a);
        setPhase("starting");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(errorMessage(e));
        setPhase("booked");
      });
    return () => {
      cancelled = true;
    };
  }, [phase, setAsset, setPhase]);

  // Phase "starting": POST /experiments, then POST /experiments/{id}/start.
  useEffect(() => {
    if (phase !== "starting" || !booking) return;
    let cancelled = false;
    // Back on this scene while the start is still settling: follow it rather
    // than create and start a second experiment on the same booking.
    const accepted = useDemoStore.getState().experiment;
    const request = EXPERIMENT_REQUEST(booking.id, asset ? [asset.id] : []);
    const start = accepted
      ? Promise.resolve(accepted)
      : tracked({ method: "POST", path: "/experiments", request }, 201, () => api.createExperiment(request)).then(
          (created) =>
            tracked({ method: "POST", path: `/experiments/${created.id}/start` }, 202, () =>
              api.startExperiment(created.id),
            ),
        );
    start
      .then((starting) => {
        if (cancelled) return null;
        // 202 gives `starting`, stored and shown at once. The store reads on
        // to `running` even if the next scene opens first.
        return settleExperiment(starting).catch((e: unknown) => {
          // The start was accepted: keep the experiment rather than offer to
          // create and start a second one on the same booking.
          if (!cancelled) setError(errorMessage(e));
          return { experiment: starting };
        });
      })
      .then((settled) => {
        if (cancelled || !settled) return;
        // Also when it failed while another scene was open: no change to quote.
        const failure =
          failureMessage(settled) ??
          (settled.experiment.status === "failed" ? `Experiment ${settled.experiment.id} failed to start.` : null);
        if (failure) {
          // A failed experiment cannot be started again: offer a new one.
          setExperiment(null);
          setError(failure);
          setPhase("booked");
          return;
        }
        setPhase("started");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(errorMessage(e));
        setPhase("booked");
      });
    return () => {
      cancelled = true;
    };
  }, [phase, booking, asset, settleExperiment, setExperiment, setPhase]);

  // "Confirm booking" runs on by itself: book, upload the site model, start
  // the experiment, then open the test. A failure stops it on this scene,
  // with the error and the step's own button to try again.
  // Not all of it at the labs yet: it books, then stops on the checklist
  const [runOn, setRunOn] = useState(false);
  const onBook = useCallback(() => {
    setError(null);
    setRunOn(allReady(usePlanStore.getState().plan?.bring ?? [], picks, (proposal?.window.start ?? PROPOSAL.window.start).slice(0, 10)));
    setPhase("booking");
  }, [setPhase, picks, proposal]);

  // What the user brings must be at the labs first: until then the booking
  // stops on its checklist for test day, and "Start testing" waits
  const plan = usePlanStore((s) => s.plan);
  const testDay = (proposal?.window.start ?? PROPOSAL.window.start).slice(0, 10);
  const ready = allReady(plan?.bring ?? [], picks, testDay);

  useEffect(() => {
    if (!runOn || error) return;
    if (phase === "booked" && !experiment && ready) setPhase("uploading");
    if (phase === "started") navigate("/twin");
  }, [runOn, error, phase, experiment, ready, setPhase, navigate]);

  const onStart = useCallback(() => {
    setError(null);
    setRunOn(true);
    setPhase("uploading");
  }, [setPhase]);

  const backToPlan = useCallback(() => {
    setProposal(null);
    setPhase("idle");
  }, [setProposal, setPhase]);

  // The plan's lab setup follows the labs in the request
  const syncLabs = usePlanStore((s) => s.syncLabs);
  useEffect(() => {
    syncLabs(picks);
  }, [picks, syncLabs]);

  // Planning until "Continue to booking"; then the booking request, made from the plan
  const planning = phase === "idle" || !proposal;
  // First step, over the whole width: the labs, and how to describe the test
  const entered = usePlanStore((s) => s.entered);
  const leave = usePlanStore((s) => s.leave);
  const enter = usePlanStore((s) => s.enter);
  const setPicking = usePlanStore((s) => s.setPicking);
  const openExample = usePlanStore((s) => s.openExample);
  const setExample = usePlanStore((s) => s.setExample);
  // Taken from an example as it is: the way back is that example, open to read
  const example = usePlanStore((s) => s.example);
  // Once booked, the breadcrumb opens the plan and the first step to look
  // at; the booking stays. Before, it goes back to change them.
  const [peek, setPeek] = useState<"booking" | "plan" | "start">("booking");
  const editable = !booking && phase === "proposed";
  const toStart = editable
    ? () => {
        backToPlan();
        leave();
      }
    : booking
      ? () => {
          setPicking(false);
          setPeek("start");
        }
      : undefined;
  const toExamples = editable
    ? () => {
        backToPlan();
        openExample(null);
      }
    : booking
      ? () => {
          openExample(null);
          setPeek("start");
        }
      : undefined;
  const toExample = editable
    ? () => {
        backToPlan();
        openExample(example);
      }
    : booking
      ? () => {
          openExample(example);
          setPeek("start");
        }
      : undefined;
  // Into the conversation: the plan may change, it is no longer the example as it is
  const toPlan = editable
    ? () => {
        backToPlan();
        setExample(null);
        enter();
      }
    : booking
      ? () => setPeek("plan")
      : undefined;
  const toBooking = () => setPeek("booking");

  if (noLabs) return <Navigate to="/catalog" replace />;

  if (planning && !entered) {
    return (
      <div className="request request--start">
        <PlanStart onOpenLabs={() => navigate("/catalog")} />
      </div>
    );
  }

  const peeking = !planning && booking ? peek : "booking";
  if (peeking === "start") {
    return (
      <div className="request request--start">
        <PlanStart onOpenLabs={() => navigate("/catalog")} booked={{ onPlan: () => setPeek("plan"), onBooking: toBooking }} />
      </div>
    );
  }

  // The conversation (the plan is a card in it), or the booking made from the plan
  const planName = plan?.name || "Your test plan";
  const crumbs: Crumb[] = planning
    ? [{ label: "Tell us about your test", icon: "calendarCheck", onClick: leave }, { label: planName }]
    : peeking === "plan"
      ? [
          { label: "Tell us about your test", icon: "calendarCheck", onClick: toStart },
          { label: planName },
        ]
      : example
        ? [
            { label: "Tell us about your test", icon: "calendarCheck", onClick: toStart },
            { label: "Start from an example", onClick: toExamples },
            { label: planName, onClick: toExample },
            { label: "Booking" },
          ]
        : [
            { label: "Tell us about your test", icon: "calendarCheck", onClick: toStart },
            { label: planName, onClick: plan ? toPlan : undefined },
            { label: "Booking" },
          ];

  return (
    <div className="request request--chat">
      <div className={`rchat${!planning && peeking === "booking" ? " rchat--booking" : ""}`}>
        <h1 className="sr-only">Tell us about your test</h1>
        <Crumbs items={crumbs} />
        {planning ? (
          <PlanChat locked={false} />
        ) : peeking === "plan" ? (
          <PlanChat locked onBack={toBooking} />
        ) : (
          <div className="rchat__booking">
            <TestPlan
              proposal={proposal}
              testbeds={testbeds}
              booking={booking}
              experiment={experiment}
              bookingPending={phase === "booking"}
              startPending={phase === "uploading" || phase === "starting"}
              uploading={phase === "uploading"}
              onBook={onBook}
              onStart={onStart}
              onOpenTest={phase === "started" ? () => navigate("/twin") : undefined}
              progress={
                runOn && !error
                  ? phase === "booking"
                    ? "Booking…"
                    : phase === "booked" || phase === "uploading"
                      ? "Handing your files to the labs…"
                      : phase === "starting"
                        ? "Starting the test…"
                        : phase === "started"
                          ? "Opening the test…"
                          : undefined
                  : undefined
              }
              onAdjust={plan && !booking ? toPlan : undefined}
              canStart={ready}
              bring={
                plan && plan.bring.length
                  ? booking
                    ? { label: "Before test day", content: <BringChecklist items={plan.bring} labs={picks} testDay={testDay} /> }
                    : { label: "Bringing", content: <BringLines items={plan.bring} labs={picks} /> }
                  : undefined
              }
              summary={
                plan
                  ? {
                      name: plan.name || "Your test plan",
                      goal: plan.goal,
                      detail: [
                        `${plan.steps.length} ${plan.steps.length === 1 ? "step" : "steps"} · ${duration(totalSeconds(plan))}`,
                        plan.conditions.length ? `${plan.conditions.length} conditions` : "",
                        `${plan.criteria.length} success ${plan.criteria.length === 1 ? "criterion" : "criteria"}`,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    }
                  : undefined
              }
            />
          </div>
        )}
        {error && <p role="alert" className="request__error">{error}</p>}
      </div>
    </div>
  );
}
