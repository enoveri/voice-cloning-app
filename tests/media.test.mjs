import test from "node:test";
import assert from "node:assert/strict";
import {
  plan,
  roles,
  restore,
  signature,
  savedTake,
  usable,
} from "../lib/takes.mjs";
import {
  placement,
  compare,
  keyframes,
  frameDetail,
  cloudWriter,
} from "../lib/director.mjs";
const row = { id: "1", text: "She said, “Good morning.” Then she smiled." };
const settings = {
  voice: "kit-eleanor",
  dialogue: "kit-otis",
  speed: 1,
  dictionary: "",
  film: false,
};
test("the cast honours balanced quotations, apostrophes, overrides and the narrator", () => {
  assert.deepEqual(
    roles('“Let’s go,” she said. "Yes!" «Hello»', "A", "B").map((r) => r.voice),
    ["B", "A", "B", "B"],
  );
  assert.deepEqual(roles("“Unclosed quote", "A", "B"), [
    { text: "“Unclosed quote", voice: "A" },
  ]);
  assert.deepEqual(
    plan({ ...row, voice: "kit-max" }, settings).parts.map((p) => p.voice),
    ["kit-max", "kit-otis", "kit-max"],
  );
  assert.equal(plan(row, { ...settings, film: true }).parts.length, 1);
});
test("only the edited take changes and matching pronunciation edits invalidate the correct take", () => {
  const before = plan(row, settings).parts;
  const changed = plan(row, {
    ...settings,
    dictionary: "morning = evening",
  }).parts;
  assert.deepEqual(
    before.map((p, i) => p.key === changed[i].key),
    [true, false, true],
  );
  assert.notEqual(
    before[0].key,
    plan(row, { ...settings, speed: 1.15 }).parts[0].key,
  );
  assert.throws(() =>
    plan(row, { ...settings, dictionary: "e = " + "a".repeat(300) }),
  );
});
test("opening a partial project yields a playable prefix and recovers later cached passages", () => {
  const spec = plan(row, settings);
  const data = {
    "clip/a": { key: spec.parts[0].key, seconds: 2 },
    "clip/c": { key: spec.parts[2].key, seconds: 3 },
  };
  const clips = new Map();
  const cache = restore([row], settings, data, clips);
  assert.equal(cache["1"].complete, false);
  assert.equal(cache["1"].seconds, 2);
  clips.set(spec.parts[1].key, { seconds: 1 });
  assert.equal(savedTake(spec, clips).seconds, 6);
  assert.equal(savedTake(spec, clips).complete, true);
  assert.equal(usable({ ...row, text: "different" }, settings, cache), null);
});
test("completed chapter-format local projects still play", () => {
  const old = { ...settings, dialogue: undefined };
  const legacy = {
    signature: JSON.stringify([row.text, old.voice, 1, ""]),
    seconds: 6,
    complete: true,
  };
  assert.equal(signature(row, old), legacy.signature);
  assert.equal(restore([row], old, { 1: legacy }, new Map())["1"], legacy);
});
test("quiet placement aligns an available window and respects a manual offset and scene end", () => {
  const levels = Array.from({ length: 100 }, (_, i) =>
    i >= 40 && i < 70 ? 0 : 100,
  );
  const scene = { from: 2, to: 8 };
  assert.equal(placement(scene, 3, levels, true), 2);
  assert.equal(placement(scene, 3, levels, false), 0);
  assert.equal(placement({ ...scene, offset: 0 }, 3, levels, true), 0);
  assert.ok(placement({ ...scene, offset: 8 }, 3, levels, true) < 3);
  assert.equal(placement(scene, 9, levels, true), 0);
});
test("static frames collapse while a small but distinct change and sharp shots survive", () => {
  const a = new Uint8Array(32 * 18 * 4),
    b = a.slice();
  b.fill(255, 0, 40);
  assert.ok(compare(a, a).same);
  assert.ok(!compare(a, b).same);
  assert.ok(frameDetail(b) > frameDetail(a));
  const key = { px: b, detail: 10, time: 2, change: 0 };
  assert.deepEqual(
    keyframes({ from: 0, to: 9 }, [
      key,
      { ...key, time: 6 },
      { ...key, px: a, detail: 0, time: 4 },
    ]),
    [{ ...key, time: 6 }],
  );
});
test("cloud tiers never silently upgrade or use preview models", () => {
  const models = [
    "2.5-flash-lite",
    "2.5-flash",
    "3-flash-preview",
    "3-flash",
  ].map((t) => ({
    name: "models/gemini-" + t,
    supportedGenerationMethods: ["generateContent"],
  }));
  assert.equal(cloudWriter(models, "lite"), models[0]);
  assert.equal(cloudWriter(models, "flash"), models[3]);
  assert.equal(cloudWriter(models.slice(1), "lite"), undefined);
});
test("a previous release's partially narrated chapter can resume at the next passage", () => {
  const r = {
    id: "1",
    legacyPassages: true,
    text:
      "All the way to the city. ".repeat(50) + "Past the trees. ".repeat(90),
  };
  const old = { ...settings, dialogue: "" };
  const cache = restore(
    [r],
    old,
    { 1: { signature: signature(r, old), parts: [{ seconds: 52 }] } },
    new Map(),
  );
  assert.equal(cache["1"].seconds, 52);
  assert.equal(cache["1"].complete, false);
});
