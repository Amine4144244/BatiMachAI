import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

// Run the application code and installed Neon SDK with only HTTP/browser APIs mocked.
const asModule = (source) => `data:text/javascript;base64,${Buffer.from(
  ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText + "\n//# sourceURL=neon-auth-test-module.js",
).toString("base64")}`;
const apiModule = asModule(await readFile(new URL("../src/lib/api.ts", import.meta.url), "utf8"));
const source = (await readFile(new URL("../src/lib/neonAuth.ts", import.meta.url), "utf8"))
  .replace('"@neondatabase/auth"', JSON.stringify(import.meta.resolve("@neondatabase/auth")))
  .replace('"./api"', JSON.stringify(apiModule))
  .replace("import.meta.env.VITE_NEON_AUTH_URL", '"https://auth.example.com/auth"');

globalThis.window = { location: new URL("http://localhost:5173/auth/callback") };
globalThis.document = {};
globalThis.history = {
  state: { idx: 0 },
  replaceState(_state, _title, url) { window.location = new URL(url); },
};
globalThis.localStorage = { getItem: () => null };
const { completeGoogleSignIn } = await import(asModule(source));
const jwt = "signed.header.payload";
const user = { id: "test-user", email: "buyer@example.com", emailVerified: true };
const authResponse = { access_token: "batimatch-token", user };

function mockRequests({ session = {}, sessionError = false, token = jwt, rejected = false } = {}) {
  window.location = new URL("http://localhost:5173/auth/callback?redirect=%2Fsupplier&neon_auth_session_verifier=test-verifier");
  const requests = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input, window.location.origin);
    requests.push({ url, init });
    if (url.pathname.endsWith("/get-session")) {
      assert.equal(url.searchParams.get("neon_auth_session_verifier"), "test-verifier");
      if (sessionError) return Response.json({ message: "Session service unavailable" }, { status: 503 });
      return Response.json(session === null ? null : { session: { id: "session-id", ...session }, user });
    }
    if (url.pathname.endsWith("/token")) return Response.json({ token });
    if (url.pathname === "/api/auth/neon") {
      assert.equal(JSON.parse(init.body).token, jwt);
      return rejected
        ? Response.json({ detail: "Compte suspendu" }, { status: 403 })
        : Response.json(authResponse);
    }
    if (url.pathname.endsWith("/sign-out")) return Response.json({ success: true });
    throw new Error(`Unexpected request: ${url.pathname}`);
  };
  return requests;
}

test("exchanges a valid Google session without an embedded token", async () => {
  const requests = mockRequests();
  assert.deepEqual(await completeGoogleSignIn(), authResponse);
  assert.deepEqual(requests.map(({ url }) => url.pathname), ["/auth/get-session", "/auth/token", "/api/auth/neon"]);
  assert.equal(window.location.searchParams.has("neon_auth_session_verifier"), false);
  assert.equal(window.location.searchParams.get("redirect"), "/supplier");
});

test("uses the signed JWT instead of the opaque session identifier", async () => {
  mockRequests({ session: { token: "opaque-session-id" } });
  assert.deepEqual(await completeGoogleSignIn(), authResponse);
});

test("rejects an expired session before exchanging tokens", async () => {
  const requests = mockRequests({ session: null });
  await assert.rejects(completeGoogleSignIn(), /Session Google introuvable/);
  assert.equal(requests.length, 1);
});

test("preserves session service errors", async () => {
  const requests = mockRequests({ sessionError: true });
  await assert.rejects(completeGoogleSignIn(), /Session service unavailable/);
  assert.equal(requests.length, 1);
});

test("does not exchange a missing JWT", async () => {
  const requests = mockRequests({ token: null });
  await assert.rejects(completeGoogleSignIn(), /jeton Google/);
  assert.equal(requests.some(({ url }) => url.pathname === "/api/auth/neon"), false);
});

test("signs out of Neon when the backend rejects the exchange", async () => {
  const requests = mockRequests({ rejected: true });
  await assert.rejects(completeGoogleSignIn(), /Compte suspendu/);
  assert.equal(requests.at(-1).url.pathname, "/auth/sign-out");
});
