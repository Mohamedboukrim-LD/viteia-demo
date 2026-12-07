import { useNavigate } from "react-router-dom";
import { BrandMark } from "../components/BrandMark";
import { Globe } from "../components/Globe";
import { EuFlag, Icon, type IconName } from "../components/icons";
import { enterAfterSignIn } from "../director/steps";
import { useDemoStore } from "../store/demoStore";
import "./SignIn.css";

/* Sign-in through the person's identity provider (T2.4: EU-ID, national eID).
   No username or password: the provider signs the person in, the portal
   exchanges its ID token for a federation token (POST /auth/token, grant
   `federated`) and reads who is signed in (GET /auth/me). The demo has no
   provider, so each button goes straight to the exchange.
   Layout: Figma, page Ideas, direction C, "Log in — your European identity",
   with the identity options only (no email and password, no sign-up). */

const PROVIDERS: { label: string; detail: string; icon: IconName | "eu" }[] = [
  { label: "Continue with EU Login", detail: "European Commission identity", icon: "eu" },
  { label: "Continue with national eID", detail: "eIDAS — e.g. SPID, Cartão de Cidadão", icon: "idCard" },
  { label: "Continue with your organisation", detail: "Single sign-on for universities and partners", icon: "buildings" },
];

export function SignIn() {
  const navigate = useNavigate();
  const pending = useDemoStore((s) => s.signInPending);
  const error = useDemoStore((s) => s.signInError);

  return (
    <div className="signin">
      <section className="signin__hero" aria-label="VITEIA">
        <div className="signin__map">
          <Globe variant="cobalt" width={640} height={980} center={[12, 52]} scale={980} />
        </div>
        <span className="signin__brand">
          <BrandMark size={34} />
          Viteia
        </span>
        <div className="signin__pitch">
          <h2>Europe's virtual-world testbeds, booked as one lab.</h2>
          <p>Robots, 5G, XR and digital twins from 22 partners — discover, book, test and validate in one place.</p>
          <dl className="signin__stats">
            <div><dt>10</dt><dd>testbeds</dd></div>
            <div><dt>22</dt><dd>partners</dd></div>
            <div><dt>11</dt><dd>countries</dd></div>
          </dl>
          <p className="signin__eu">
            <EuFlag />
            <span>
              Funded by the European Union
              <small>Digital Europe Programme · 22 partners in 11 countries</small>
            </span>
          </p>
        </div>
      </section>

      <section className="signin__side" aria-labelledby="signin-title">
        <div className="signin__top">
          <span className="signin__help"><Icon name="question" /> Need help?</span>
          <span className="signin__lang"><Icon name="translate" /> English <small>EN</small> <Icon name="caretDown" size={14} /></span>
        </div>

        <div className="signin__card">
          <h1 id="signin-title" className="signin__title">Log in to Viteia</h1>
          <p className="signin__lead">Use your European digital identity — no new password needed.</p>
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
            <Icon name="shield" size={16} />
            Viteia only receives your name, email and organisation from your identity provider (GDPR).
          </p>
          {pending && <p className="signin__pending" role="status">Signing in…</p>}
          {error && (
            <p role="alert" className="signin__error">
              {error}
            </p>
          )}
        </div>

        <footer className="signin__foot">
          <span>© 2027 VITEIA consortium · Grant 101330640</span>
          <span>Privacy</span>
          <span>Terms</span>
          <span>Accessibility</span>
        </footer>
      </section>
    </div>
  );
}
