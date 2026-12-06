import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/api.ts", import.meta.url), "utf8");
const module = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText + "\n//# sourceURL=private-media-test-module.js";
const { apiFetch, ApiError } = await import(`data:text/javascript;base64,${Buffer.from(module).toString("base64")}`);
let token = "test-access-token";
globalThis.localStorage = {
  getItem: () => token,
  setItem: (_key, value) => { token = value; },
  removeItem: () => { token = null; },
};

test("loads authenticated media as a Blob without JSON parsing", async () => {
  globalThis.fetch = async (path, options) => {
    assert.equal(path, "/api/files/test-photo");
    assert.equal(options.headers.get("Authorization"), "Bearer test-access-token");
    assert.equal(options.credentials, "include");
    assert.equal(options.responseType, undefined);
    return new Response(new Uint8Array([255, 216, 255]), { headers: { "Content-Type": "image/jpeg" } });
  };
  const result = await apiFetch("/api/files/test-photo", { responseType: "blob" });
  assert.ok(result instanceof Blob);
  assert.equal(result.type, "image/jpeg");
  assert.deepEqual([...new Uint8Array(await result.arrayBuffer())], [255, 216, 255]);
});

test("preserves binary response mode across token refresh", async () => {
  let calls = 0;
  globalThis.fetch = async (path, options) => {
    calls++;
    if (calls === 1) return Response.json({ detail: "expired" }, { status: 401 });
    if (calls === 2) {
      assert.equal(path, "/api/auth/refresh");
      return Response.json({ access_token: "test-refreshed-token" });
    }
    assert.equal(options.headers.get("Authorization"), "Bearer test-refreshed-token");
    return new Response("private-photo", { headers: { "Content-Type": "image/jpeg" } });
  };
  const result = await apiFetch("/api/files/test-photo", { responseType: "blob" });
  assert.equal(await result.text(), "private-photo");
  assert.equal(calls, 3);
});

test("keeps private-file refusal as an API error", async () => {
  globalThis.fetch = async () => Response.json({ detail: "Accès refusé" }, { status: 403 });
  await assert.rejects(apiFetch("/api/files/test-photo", { responseType: "blob" }), (error) => error instanceof ApiError && error.status === 403);
});
