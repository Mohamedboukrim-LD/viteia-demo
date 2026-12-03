import { useNavigate } from "react-router-dom";
import { enterAfterSignIn } from "../director/steps";
import { useDemoStore } from "../store/demoStore";
import "./SignIn.css";

/* Sign-in through the person's identity provider (T2.4: EU-ID, national eID).
   No username or password: the provider signs the person in, the portal
   exchanges its ID token for a federation token (POST /auth/token, grant
   `federated`) and reads who is signed in (GET /auth/me). The demo has no
   provider, so the button goes straight to the exchange. */
export function SignIn() {
  const navigate = useNavigate();
  const pending = useDemoStore((s) => s.signInPending);
  const error = useDemoStore((s) => s.signInError);

  return (
    <div className="signin">
      <section className="signin__card" aria-labelledby="signin-title">
        <h1 id="signin-title" className="signin__title">Sign in to VITEIA</h1>
        <p className="signin__lead">Use the digital identity of your country or the EU.</p>
        <button
          type="button"
          className="btn btn--primary signin__button"
          onClick={() => enterAfterSignIn(navigate)}
          disabled={pending}
        >
          {pending ? "Signing in…" : "Sign in with EU-ID / national eID"}
        </button>
        {error && (
          <p role="alert" className="signin__error">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
