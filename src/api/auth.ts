import { readError } from "./errors";
import { tracked } from "./log";
import type { components } from "./schema";

type TokenRequest = components["schemas"]["TokenRequest"];
type TokenResponse = components["schemas"]["TokenResponse"];

/* Federation token. The person is already signed in at their organisation's
   identity provider; the portal exchanges the provider's ID token for a
   federation token (grant `federated`) once, before the first call. The demo
   has no provider: it sends the ID token of the spec example, which the mock
   accepts. The exchange is logged like every call, so the API panel starts
   with it. */

const BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:4010";

export const FEDERATED_GRANT: TokenRequest = {
  grantType: "federated",
  idToken: "eyJhbGciOi…",
  scope: "testbeds:read bookings:write experiments:write telemetry:read results:read assets:write",
};

let token: string | null = null;
let pending: Promise<string> | null = null;

async function exchange(request: TokenRequest): Promise<TokenResponse> {
  const res = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!res.ok) throw await readError(res, "POST", "/auth/token");
  return (await res.json()) as TokenResponse;
}

export const auth = {
  // Callers that ask while the exchange is out share it, so it is logged once.
  async token(): Promise<string> {
    if (token) return token;
    pending ??= tracked({ method: "POST", path: "/auth/token", request: FEDERATED_GRANT }, 200, () =>
      exchange(FEDERATED_GRANT),
    )
      .then((body) => {
        token = body.accessToken;
        return token;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  },
  // Tests set a token directly. A reset (R) clears it, so every take of the
  // recording starts with the same exchange.
  set(value: string | null) {
    token = value;
  },
};
