import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lines,
  documentText,
  voiceRequest,
  expired,
} from "../lib/business.mjs";
import { studioDestination } from "../lib/return-path.mjs";

const path = "https://test.invalid/api/v1/voice",
  token = "vb_" + "a".repeat(64);
const request = (body, suffix = "") =>
  new Request(path + suffix, {
    headers: { authorization: "Bearer " + token },
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
  });
test("keys stay out of links and unauthenticated requests do not contact the database", async () => {
  let hits = 0;
  const res = await voiceRequest(
    new Request(path + "?key=" + token),
    () => hits++,
  );
  assert.equal(res.status, 401);
  assert.equal(hits, 0);
  assert.equal(
    studioDestination("/studio/business", "?view=Brand%20voices&token=secret"),
    "/studio/business?view=Brand%20voices",
  );
});
test("script queue strips unexpected parameters and rejects empty or long scripts", async () => {
  let payload;
  const r = await voiceRequest(
    request({ script: " Hello ", voice: "secret", result: "fake" }),
    (args) => {
      payload = args;
      return { id: "a" };
    },
  );
  assert.equal(r.status, 202);
  assert.deepEqual(payload, {
    token,
    act: "submit",
    payload: { script: "Hello" },
  });
  for (const script of ["", "a".repeat(351), null])
    assert.equal(
      (await voiceRequest(request({ script }), () => null)).status,
      400,
    );
});
test("delivery returns uncached MPEG data and preserves denial and quota responses", async () => {
  let res = await voiceRequest(request(null, "?id=abc"), ({ act, payload }) =>
    act === "job" && payload.id === "abc" ? { audio: "/\n/s=" } : null,
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Type"), "audio/mpeg");
  assert.match(res.headers.get("Cache-Control"), /no-store/);
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [255, 251]);
  for (const [error, status] of [
    ["scope", 403],
    ["full", 429],
    ["limit", 429],
    ["missing", 404],
  ])
    assert.equal(
      (await voiceRequest(request(), () => ({ error }))).status,
      status,
    );
});
test("batch limits validate scripts without swallowing punctuation or blank lines", () => {
  assert.deepEqual(lines(" Hello!\r\n\n Webale nnyo. "), [
    "Hello!",
    "Webale nnyo.",
  ]);
  assert.throws(() => lines("a\n".repeat(201)));
  assert.throws(() => lines("..."));
  assert.throws(() => lines("a".repeat(351)));
});
test("procurement records include project-specific purpose, signature, fee and limits", () => {
  const d = {
    id: "PO-123",
    state: "quoted",
    service: "Speech dataset",
    title: "Test",
    purpose: "Evaluation",
    scope: "For internal evaluation",
    usd: 300,
    signer: "Named person",
    accepted: "2026-02-01",
    quoted: "2020-01-01",
    terms_version: "business-v1",
  };
  assert.ok(expired(d));
  const record = documentText(
    d,
    { title: "Voice collection", minutes: 15 },
    "Invoice",
  );
  for (const part of [
    "Evaluation",
    "90 days",
    "Named person",
    "$300",
    "PO-123",
    "Quote expired",
    "business-v1",
  ])
    assert.ok(record.includes(part));
});
