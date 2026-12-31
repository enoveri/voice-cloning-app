import test from "node:test";
import assert from "node:assert/strict";
import { captionCues, localCopy } from "../lib/creative.mjs";
import { renderPlan } from "../lib/production-tools.mjs";

const original = {
  title: "Intro",
  scenes: [
    {
      title: "Opening",
      voice_id: "speaker",
      language: "en",
      script: "Hello",
      gain: -1,
      pause: 0.75,
      pronunciations: [["a", "b"]],
      take: { id: "source" },
    },
  ],
};
test("language copies preserve the mix but require new audio and new pronunciation review", () => {
  const p = localCopy(original, [" Oli otya "], "lg", [], "Luganda"),
    s = p.scenes[0];
  assert.equal(s.model_id, "manual");
  assert.equal(s.script, "Oli otya");
  assert.equal(s.take, undefined);
  assert.equal(s.pronunciations, undefined);
  assert.equal(s.voice_id, "speaker");
  assert.equal(s.pause, 0.75);
  assert.equal(s.gain, -1);
  assert.equal(original.scenes[0].take.id, "source");
  assert.match(
    renderPlan(
      [s],
      new Map(),
      [{ id: "speaker" }],
      [],
      { chars_per_script: 90, chars_per_month: 90, scripts_per_day: 1 },
      { chars_used: 0 },
    ).issues[0],
    /Record/,
  );
  assert.throws(() => localCopy(original, [" "], "sw", [], "Swahili"));
  assert.equal(
    localCopy(
      original,
      ["Habari"],
      "sw",
      [{ id: "test", languages: ["sw"] }],
      "Swahili",
    ).scenes[0].model_id,
    "test",
  );
});
test("caption cues respect narration duration, gaps and long unspaced text", () => {
  const cues = captionCues(
    [
      { script: "Hello dear friend", seconds: 3, pause: 0.5 },
      { script: "歡迎來到我們的頻道", seconds: 2 },
    ],
    7,
  );
  assert.equal(cues[0].from, 0);
  assert.equal(cues[2].to, 3);
  assert.equal(cues[3].from, 3.5);
  assert.equal(cues.at(-1).to, 5.5);
  assert.ok(cues.every((q) => q.text.length <= 7 && q.to > q.from));
});
