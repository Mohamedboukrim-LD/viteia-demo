import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { BrandMark } from "../components/BrandMark";
import { EuFlag, Icon, type IconName } from "../components/icons";
import { enterAfterSignIn } from "../director/steps";
import { useDemoStore } from "../store/demoStore";
import "./SignIn.css";

/* Sign-in through the person's identity provider (T2.4: EU-ID, national eID).
   No username or password: the provider signs the person in, the portal
   exchanges its ID token for a federation token (POST /auth/token, grant
   `federated`) and reads who is signed in (GET /auth/me). The demo has no
   provider, so each button goes straight to the exchange.
   Layout: the lab video on the left, the login box on the right; the
   identity options only (no email and password, no sign-up). */

const PROVIDERS: { label: string; detail: string; icon: IconName | "eu" }[] = [
  { label: "Continue with EU Login", detail: "European Commission identity", icon: "eu" },
  { label: "Continue with national eID", detail: "eIDAS, such as SPID or Cartão de Cidadão", icon: "idCard" },
  { label: "Continue with your organisation", detail: "Single sign-on for universities and partners", icon: "buildings" },
];

export function SignIn() {
  const navigate = useNavigate();
  const pending = useDemoStore((s) => s.signInPending);
  const error = useDemoStore((s) => s.signInError);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = video.current;
    if (v && window.matchMedia("(prefers-reduced-motion: reduce)").matches) v.pause();
  }, []);

  return (
    <div className="signin">
      {/* Left: a robot arm handling a wafer in a clean room (Pexels, free
          licence), slowed down and lightly desaturated, with the brand and the
          EU acknowledgement over it. Paused when reduced motion is on. */}
      <aside className="signin__visual">
        <div className="signin__video" aria-hidden="true">
          <video ref={video} src="/video/lab-robot.mp4" poster="/video/lab-robot-poster.jpg" autoPlay muted loop playsInline preload="auto" />
        </div>
        <span className="signin__brand">
          <BrandMark size={34} />
          Viteia
        </span>
        {/* EU acknowledgement: emblem on the left of the text, as the EU
            visibility guidelines ask */}
        <p className="signin__eu">
          <EuFlag width={36} />
          <span>
            Funded by the European Union
            <small>© 2027 VITEIA consortium · Grant 101330640</small>
          </span>
        </p>
      </aside>

      {/* Right: the login box on a quiet page colour */}
      <div className="signin__panel">
        <header className="signin__top">
          <span className="signin__tools">
            <span className="signin__tool"><Icon name="question" size={16} /> Help</span>
            <span className="signin__tool signin__tool--lang" title="Language">
              <Icon name="translate" size={16} /> English <Icon name="caretDown" size={12} />
            </span>
          </span>
        </header>

        <section className="signin__card" aria-labelledby="signin-title">
          <h1 id="signin-title" className="signin__title">Log in to Viteia</h1>
          <p className="signin__lead">Use your European digital identity. No new password needed.</p>
          <div className="signin__providers">
            {PROVIDERS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="provider"
                onClick={() => enterAfterSignIn(navigate)}
                disabled={pending}
              >
                <span className="provider__icon">{p.icon === "eu" ? <EuFlag width={30} /> : <Icon name={p.icon} />}</span>
                <span className="provider__text">
                  <strong>{p.label}</strong>
                  <small>{p.detail}</small>
                </span>
                <Icon name="caretRight" />
              </button>
            ))}
          </div>
          <p className="signin__gdpr">
            <span className="signin__gdpr-icon"><Icon name="shield" size={18} /></span>
            <span>Viteia only receives your name, email and organisation from your identity provider <strong>(GDPR)</strong>.</span>
          </p>
          {pending && <p className="signin__pending" role="status">Signing in…</p>}
          {error && (
            <p role="alert" className="signin__error">
              {error}
            </p>
          )}
        </section>

        <footer className="signin__foot">
          <nav className="signin__links" aria-label="Legal">
            <span>Privacy</span>
            <span>Terms</span>
            <span>Accessibility</span>
          </nav>
        </footer>
      </div>
    </div>
  );
}
