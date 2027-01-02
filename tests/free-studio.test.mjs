import test from "node:test";
import assert from "node:assert/strict";
import {
  available,
  validScenes,
  cleanSegments,
  eligible,
  produce,
} from "../lib/free-studio.mjs";
import { dialogueRows } from "../lib/director.mjs";
const sample = {
  language: "English",
  style: "Documentary",
  provider: "gemini",
  scenes: [{ words: 10, image: "data:image/jpeg;base64,/9j/AAAA" }],
  context: "",
  previous: "",
};
test("an unlisted paid Google model cannot replace an approved free model", async () => {
  const list = async () =>
    Response.json({
      models: [
        {
          name: "models/gemini-5-pro",
          supportedGenerationMethods: ["generateContent"],
        },
      ],
    });
  assert.equal(await available("gemini", "placeholder", list), null);
  assert.equal(eligible("UG"), true);
  assert.equal(eligible("GB"), false);
  assert.equal(eligible(null), false);
  await assert.rejects(() =>
    produce("gemini", "x", "other", sample, null, () => assert.fail()),
  );
});
test("only bounded reduced JPEG frames reach the provider", () => {
  assert.ok(validScenes(sample));
  assert.ok(
    !validScenes({
      ...sample,
      scenes: [{ words: 6, image: "https://example.org/frame.jpg" }],
    }),
  );
  assert.ok(
    !validScenes({
      ...sample,
      provider: "openrouter",
      scenes: Array(5).fill(sample.scenes[0]),
    }),
  );
  assert.ok(!validScenes({ ...sample, context: "x".repeat(401) }));
});
test("OpenRouter uses the free route regardless of submitted model or URL", async () => {
  const output = await produce(
    "openrouter",
    "x",
    "premium",
    { ...sample, url: "https://example.org" },
    null,
    async (url, options) => {
      assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
      assert.equal(JSON.parse(options.body).model, "openrouter/free");
      return Response.json({
        choices: [
          { message: { content: JSON.stringify({ lines: ["One line."] }) } },
        ],
      });
    },
  );
  assert.deepEqual(output.lines, ["One line."]);
});
test("no silent fallback on quota, malformed or incomplete output", async () => {
  let n = 0;
  await assert.rejects(
    () =>
      produce(
        "gemini",
        "x",
        "gemini-3.1-flash-lite",
        sample,
        null,
        async () => {
          n++;
          return new Response("", { status: 429 });
        },
      ),
    /quota/,
  );
  assert.equal(n, 1);
  await assert.rejects(() =>
    produce("openrouter", "x", "openrouter/free", sample, null, async () =>
      Response.json({ choices: [{ message: { content: '{"lines":[]}' } }] }),
    ),
  );
});
test("Whisper sends an audio file only, filters silence and merges adjacent fragments", async () => {
  const audio = new Blob(["audio"], { type: "audio/wav" });
  const result = await produce(
    "groq",
    "x",
    "whisper-large-v3-turbo",
    audio,
    null,
    async (url, opts) => {
      assert.ok(url.endsWith("/audio/transcriptions"));
      assert.equal(opts.body.get("file").type, "audio/wav");
      return Response.json({
        segments: [
          { start: 1, end: 2, text: "Hello" },
          { start: 2, end: 3, text: "world." },
          { start: 5, end: 6, text: "Bye." },
          { start: 8, end: 9, text: "noise", no_speech_prob: 0.99 },
        ],
      });
    },
  );
  assert.deepEqual(dialogueRows(result.segments, 10), [
    { from: 1, to: 5, text: "Hello world." },
    { from: 5, to: 10, text: "Bye." },
  ]);
  assert.throws(() => dialogueRows(cleanSegments({}), 10));
});
