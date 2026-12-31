import { test } from "node:test";
import assert from "node:assert/strict";
import {
  breaks,
  sections,
  passages,
  cleanCaption,
  cuesFor,
  srt,
  repeated,
} from "../lib/story.mjs";
import { studioDestination } from "../lib/return-path.mjs";
test("book import preserves front matter, chapter numbers and all words", () => {
  const rows = sections(
    "Title\r\nPreface\nA beginning.\nChapter 1\nTwo birds.\n# A new day\nIt rains.",
    "Draft",
  );
  assert.deepEqual(
    rows.map((r) => r.title),
    ["Draft", "Preface", "Chapter 1", "A new day"],
  );
  assert.equal(rows.at(-1).text, "A new day\nIt rains.");
  assert.throws(() => sections("    ", "No title"));
});
test("passage checkpoints preserve order and handle long words", () => {
  const s = "A clear day. Birds circle above the lake.\n".repeat(355).trim();
  const parts = passages(s);
  assert.ok(parts.length > 2 && parts.every((p) => p.length <= 1250));
  assert.equal(parts.join(" ").replace(/\s+/g, " "), s.replace(/\s+/g, " "));
  assert.equal(passages("a".repeat(5000)).join("").length, 5000);
});
test("scene boundaries prefer abrupt changes and stay contiguous through final frame", () => {
  const shots = breaks(
    28,
    [
      { time: 8, change: 0.8 },
      { time: 18, change: 0.2 },
    ],
    9,
  );
  assert.equal(shots[0].to, 8);
  assert.equal(shots.at(-1).to, 28);
  for (let i = 1; i < shots.length; i++)
    assert.equal(shots[i].from, shots[i - 1].to);
  assert.equal(breaks(2, [], 9).length, 1);
});
test("repeated shots are suppressed and captions never cross a cut", () => {
  assert.equal(cleanCaption("  a dog walks . "), "A dog walks.");
  assert.ok(repeated("The man is on a boat.", "A man on the boat."));
  assert.equal(repeated("A dog.", "An orange."), false);
  const cues = cuesFor([
    { from: 0, to: 9, muted: true, text: "Muted" },
    {
      from: 9,
      to: 15,
      seconds: 11,
      text: "Some beautiful white birds are gathering over the surface of the water.",
    },
  ]);
  assert.ok(cues.length > 1);
  assert.equal(cues[0].from, 9);
  assert.ok(Math.abs(cues.at(-1).to - 15) < 0.001);
  assert.ok(srt(cues).includes("00:00:09,000 --> "));
  assert.ok(!srt(cues).includes("Muted"));
});
test("video and audiobook sign-in return paths retain no media data", () => {
  for (const p of ["/studio/video", "/studio/audiobook"])
    assert.equal(studioDestination(p, "?key=secret"), p);
});
