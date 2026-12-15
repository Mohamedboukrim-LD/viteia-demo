import { useEffect, useRef, useState } from "react";
import { headsetsText, type Headsets } from "../data/site";
import { Icon } from "./icons";
import "./VrModal.css";

/* A pairing code for the headset, the same for one experiment: six digits
   read in two groups */
function pairingCode(seed: string) {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 1_000_000;
  const digits = String(h).padStart(6, "0");
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

/* "View it in VR": how to follow the same run from a headset, in three
   steps, with the pairing code and the headsets' status (how many already
   follow the run, as the "View in VR" switch says). A native modal dialog:
   focus stays inside, Escape and the backdrop close it, and it shows above
   the simulation in full screen too. */
export function VrModal({
  open,
  onClose,
  experimentId,
  xrLab,
  headsets,
}: {
  open: boolean;
  onClose: () => void;
  experimentId: string;
  xrLab: string;
  headsets: Headsets | undefined;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const code = pairingCode(experimentId);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code.replace(" ", ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard refused: the code stays on screen */
    }
  };

  return (
    <dialog
      ref={ref}
      className="vr"
      aria-labelledby="vr-title"
      onClose={onClose}
      onClick={(e) => {
        // a click on the backdrop (the dialog itself, outside its card) closes it
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="vr__card">
        <header className="vr__head">
          <span className="vr__badge" aria-hidden="true">
            <Icon name="vr" size={22} />
          </span>
          <div>
            <h2 id="vr-title" className="vr__title">View this test in VR</h2>
            <p className="vr__lead">Walk the site at the robot's eye level. The headset shows the same run as this page, live.</p>
          </div>
          <button type="button" className="close-btn vr__close" aria-label="Close" onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </header>

        <ol className="vr__steps">
          <li>
            <span className="vr__n">1</span>
            <div>
              <strong>Put on a headset</strong>
              <p>Use the XR headsets booked at {xrLab}, or any headset with a web browser.</p>
            </div>
          </li>
          <li>
            <span className="vr__n">2</span>
            <div>
              <strong>Open VITEIA in the headset's browser</strong>
              <p>Sign in with the same European identity you use here.</p>
            </div>
          </li>
          <li>
            <span className="vr__n">3</span>
            <div>
              <strong>Enter this code</strong>
              <div className="vr__code">
                <span className="vr__digits" aria-label={`Code ${code}`}>
                  {code}
                </span>
                <button type="button" className="vr__copy" onClick={copy}>
                  <Icon name={copied ? "check" : "copy"} size={15} />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p>Valid for 10 minutes, for this experiment only.</p>
            </div>
          </li>
        </ol>

        <footer className="vr__foot">
          <p className="vr__wait" role="status">
            <span className="vr__pulse" aria-hidden="true" />
            {headsets ? `${headsetsText(headsets)} connected · waiting for another…` : "Waiting for a headset to connect…"}
          </p>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </dialog>
  );
}
