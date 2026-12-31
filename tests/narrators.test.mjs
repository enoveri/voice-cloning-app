import test from "node:test";
import assert from "node:assert/strict";
import { recommend, alternate, narrators } from "../lib/engines/narrators.mjs";
import { zonos, zonosInput, sunbird } from "../lib/engines/hosted.mjs";
import { newScene } from "../lib/production.mjs";
import { renderPlan } from "../lib/production-tools.mjs";
import { files } from "../public/speech/packs.mjs";
import lug from "../public/speech/luganda.mjs";

test("recommendations stay local, with alternatives in the same language", () => {
  assert.equal(recommend("en", "light").id, "kit");
  assert.equal(recommend("en", "light", ["kok"]).id, "kok");
  assert.equal(recommend("en", "quality", ["kit"]).id, "kok");
  assert.equal(recommend("lg", "quality", ["sun"]).id, "tiny");
  for (const model of narrators) {
    const next = alternate(model, []);
    assert.notEqual(next.id, model.id);
    assert.equal(next.lang, model.lang);
    if (model.remote) assert.ok(!next.remote);
  }
});

test("each local voice maps to pinned files, unknown voices are rejected", () => {
  for (const m of narrators.filter((m) => !m.remote)) {
    for (const [voice] of m.voices) {
      for (const url of files(m.id, m.lang, voice)) {
        assert.equal(new URL(url).origin, "https://huggingface.co");
        assert.match(url, /\/resolve\/[a-f0-9]{40}\//);
      }
    }
    assert.throws(() => files(m.id, m.lang, "../unknown"));
  }
});
test("Luganda produces aligned token and stress arrays", () => {
  const { ids, stress } = lug.phonemize(
    "Oli otya? Tukwanirizza mu kibuga Kampala.",
  );
  assert.ok(ids.length > 12 && ids.every(Number.isInteger));
  assert.equal(ids.length, stress.length);
  assert.equal(lug.phonemize("..."), null);
});
test("ZONOS preset sends no personal sample or cookies and rejects non-audio responses", async (t) => {
  assert.throws(() => zonosInput("Hello", "lg", 42));
  assert.equal(zonosInput("Bonjour", "fr", 42).language, "fr_fr");
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    const req = JSON.parse(opts.body);
    assert.equal(opts.credentials, "omit");
    assert.equal(req.language, "en_us");
    assert.equal(req.speaker_embedding_id, "demo");
    assert.ok(!("speaker_audio_base64" in req));
    return new Response("invalid".repeat(100));
  });
  await assert.rejects(
    zonos({ text: "Hello", language: "en", voice: "demo", seed: 42 }),
    /no playable audio/,
  );
});
test("Sunbird never fetches files outside the demo origin", async (t) => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++requests === 1
      ? Response.json({ event_id: "a".repeat(32) })
      : new Response(
          'event: complete\ndata: [{"url":"https://example.invalid/gradio_api/file=output.wav"}]\n',
        ),
  );
  await assert.rejects(sunbird("Oli otya?"), /unknown audio link/);
  assert.equal(requests, 2);
});
test("ZONOS project cloning requires the creator's own voice", () => {
  const scene = newScene("Intro", "Hello", "v", "en", "zonos", "s");
  const plan = (relationship) =>
    renderPlan(
      [scene],
      new Map(),
      [{ id: "v", relationship }],
      [{ id: "zonos", tier: "free", languages: ["en"], sends: "Zyphra" }],
      { chars_per_script: 200, chars_per_month: 200, scripts_per_day: 5 },
      { chars_used: 0 },
    );
  for (const who of ["child", "present", undefined]) {
    assert.equal(plan(who).queue.length, 0);
    assert.match(plan(who).issues[0], /own voice/);
  }
  assert.equal(plan("self").queue.length, 1);
  assert.match(plan("self").providers[0], /Zyphra/);
});
