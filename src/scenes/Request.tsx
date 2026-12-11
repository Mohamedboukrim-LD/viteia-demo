import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage, type Testbed } from "../api/client";
import { tracked } from "../api/log";
import { failureMessage } from "../api/settle";
import { AssistantChat } from "../components/AssistantChat";
import { RequestLabs } from "../components/RequestLabs";
import { TestPlan } from "../components/TestPlan";
import { twinSceneModule } from "../components/lazy";
import { EXPERIMENT_REQUEST, PROPOSAL, SITE_MODEL, USER_REQUEST, assistantFor } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import "./Request.css";

export function Request() {
  const phase = useDemoStore((s) => s.requestPhase);
  const setPhase = useDemoStore((s) => s.setRequestPhase);
  const setRequestText = useDemoStore((s) => s.setRequestText);
  const requestText = useDemoStore((s) => s.requestText);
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
  const toggleRequestLab = useDemoStore((s) => s.toggleRequestLab);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  // The labs picked in Discover: shown here, and the assistant starts from them
  const picks = useMemo(
    () => requestLabIds.map((id) => testbeds.find((t) => t.id === id)).filter((t): t is Testbed => t !== undefined),
    [requestLabIds, testbeds],
  );
  const answer = useMemo(() => assistantFor(picks, testbeds), [picks, testbeds]);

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

  const onTyped = useCallback(() => {
    setRequestText(USER_REQUEST);
    setPhase("sent");
  }, [setRequestText, setPhase]);

  const onSubmit = useCallback(
    (text: string) => {
      setRequestText(text);
      setPhase("sent");
      window.setTimeout(() => {
        useDemoStore.getState().setRequestPhase("proposed");
      }, 700);
    },
    [setRequestText, setPhase],
  );

  const onBook = useCallback(() => {
    setError(null);
    setPhase("booking");
  }, [setPhase]);

  const onStart = useCallback(() => {
    setError(null);
    setPhase("uploading");
  }, [setPhase]);

  const assistantVisible = !["idle", "typing", "sent"].includes(phase);

  return (
    <div className="request">
      <section className="request__chat" aria-label="Assistant">
        <header className="request__head">
          <h1 className="title-xl">Tell us about your test</h1>
          {picks.length > 0 && (
            <RequestLabs
              labs={picks}
              editable={phase === "idle"}
              answered={proposal !== null}
              onRemove={toggleRequestLab}
              onAdd={() => navigate("/catalog")}
            />
          )}
        </header>
        <AssistantChat
          userText={requestText || USER_REQUEST}
          assistantLead={answer.lead}
          assistantReply={assistantVisible ? answer.reply : null}
          asset={asset}
          onTyped={onTyped}
          onSubmit={onSubmit}
        />
        {error && <p role="alert" className="request__error">{error}</p>}
      </section>
      <aside className="request__side">
        {proposal ? (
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
          />
        ) : (
          <p className="request__waiting card">Your test plan will appear here once the assistant has an answer.</p>
        )}
      </aside>
    </div>
  );
}
