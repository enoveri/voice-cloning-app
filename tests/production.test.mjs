import test from "node:test";
import assert from "node:assert/strict";
import {
  fromTemplate,
  newScene,
  sceneIdentity,
  readyTake,
  moveScene,
  projectStats,
  sceneCaptions,
  transcript,
} from "../lib/production.mjs";
test("templates produce independent scenes and preserve selected defaults", () => {
  const p = fromTemplate("podcast", {
    voice: "v123",
    language: "sw",
    model: "voxcpm",
  });
  assert.equal(p.scenes.length, 4);
  assert.equal(new Set(p.scenes.map((s) => s.id)).size, 4);
  assert.ok(
    p.scenes.every(
      (s) =>
        s.voice_id === "v123" && s.language === "sw" && s.model_id === "voxcpm",
    ),
  );
});
const scene = newScene(
  "Intro",
  "Hello there",
  "voice",
  "en",
  "chatterbox",
  "scene-a",
);
const take = {
  id: "take",
  status: "done",
  script: "Hello there",
  voice_id: "voice",
  language: "en",
  seconds: 2.5,
};
const done = { ...scene, take: { id: "take", identity: sceneIdentity(scene) } };
test("only a matching finished take is ready; editing text, voice, language or model invalidates it", () => {
  assert.equal(readyTake(done, take), true);
  for (const patch of [
    { script: "Changed" },
    { language: "sw" },
    { voice_id: "other" },
    { model_id: "pocket" },
  ])
    assert.equal(readyTake({ ...done, ...patch }, take), false);
  assert.equal(readyTake(done, { ...take, status: "deleted" }), false);
  assert.equal(readyTake(done, null), false);
});
test("scene reordering is immutable and safe at boundaries", () => {
  const a = [1, 2, 3];
  assert.deepEqual(moveScene(a, 1, 1), [1, 3, 2]);
  assert.deepEqual(a, [1, 2, 3]);
  assert.equal(moveScene(a, 0, -1), a);
});
test("project export duration and SRT respect pauses and do not add a trailing pause", () => {
  const b = { ...done, id: "scene-b", pause: 3 };
  const takes = new Map([["take", take]]);
  assert.deepEqual(projectStats([done, b], takes), {
    ready: 2,
    characters: 22,
    seconds: 5.5,
  });
  assert.match(
    sceneCaptions([done, b], takes),
    /00:00:00,000 --> 00:00:02,500/,
  );
  assert.match(
    sceneCaptions([done, b], takes),
    /00:00:03,000 --> 00:00:05,500/,
  );
  assert.throws(
    () => sceneCaptions([{ ...done, script: "Stale" }], takes),
    /current saved take/,
  );
  assert.match(
    transcript({ title: "My project", scenes: [done] }),
    /My project\n\nIntro\nHello there/,
  );
});
import {
  parseScript,
  mixLevels,
  renderPlan,
} from "../lib/production-tools.mjs";
test("speaker labels, plain scripts, punctuation and size boundaries", () => {
  const text = "Asha: Hello!\r\n\nGuest: Good morning.\nAsha: At 12:30.";
  assert.deepEqual(
    parseScript(text, true, 50).map((p) => p.role),
    ["Asha", "Guest", "Asha"],
  );
  assert.equal(parseScript(text, false, 50)[0].text, "Asha: Hello!");
  assert.deepEqual(
    parseScript("Hi. More text.", false, 10).map((p) => p.text),
    ["Hi.", "More text."],
  );
  assert.throws(() => parseScript("hello\n".repeat(25), true, 50), /24 scenes/);
  assert.deepEqual(
    parseScript("😃😃😃", false, 3).map((p) => p.text),
    ["😃", "😃", "😃"],
  );
});
test("render queue skips valid takes, validates providers, enforces usage", () => {
  const config = [
    [{ id: "voice" }],
    [{ id: "chatterbox", languages: ["en"], tier: "free", sends: "demo" }],
    { chars_per_month: 50, chars_per_script: 25, scripts_per_day: 2 },
    { chars_used: 20, scripts_today: 1 },
  ];
  const stats = renderPlan([done, scene], new Map([["take", take]]), ...config);
  assert.equal(stats.queue.length, 1);
  assert.equal(stats.chars, 11);
  assert.deepEqual(stats.issues, []);
  assert.match(stats.providers[0], /Public demo/);
  assert.equal(
    renderPlan([scene, scene, scene], new Map(), ...config).issues.length,
    2,
  );
  assert.match(
    renderPlan([{ ...scene, language: "lg" }], new Map(), ...config).issues[0],
    /compatible/,
  );
});
test("mixes respect pauses, allow attenuation, protect peaks and omit final silence", () => {
  const out = mixLevels([[1, -1], [0.5]], [6, -6], 10, [0.3, 5]);
  assert.equal(out.seconds, 0.6);
  assert.deepEqual([...out.samples.slice(0, 5)], [1, -1, 0, 0, 0]);
  assert.ok(Math.abs(out.samples[5] - 0.25) < 0.002);
});
import { spokenText } from "../lib/production.mjs";
test("pronunciation keeps original subtitles, replaces whole literal terms once, and invalidates only changed speech", () => {
  const s = {
    ...scene,
    script: "U.S. and UGX, LUGX, M+ (M) and AI Labs.",
    pronunciations: [
      ["U.S.", "US"],
      ["UGX", "Ugandan shillings"],
      ["M+", "M plus"],
      ["AI Labs", "A I Labs"],
      ["AI", "A I"],
      ["US", "United States"],
    ],
  };
  assert.equal(
    spokenText(s),
    "US and Ugandan shillings, LUGX, M plus (M) and A I Labs.",
  );
  assert.equal(
    readyTake({ ...done, pronunciations: s.pronunciations }, take),
    true,
  );
  const changed = { ...done, pronunciations: [["Hello", "Hi"]] };
  assert.equal(readyTake(changed, take), false);
  changed.take = { id: "take", identity: sceneIdentity(changed) };
  assert.match(
    sceneCaptions(
      [changed],
      new Map([["take", { ...take, script: "Hi there" }]]),
    ),
    /Hello there/,
  );
});
