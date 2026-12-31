// ViT-GPT2. The worker sees reduced RGB frames, never a video URL.
import * as ort from "/pocket/ort.wasm.min.mjs";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = self.location.origin + "/pocket/";
const base =
  "https://huggingface.co/Xenova/vit-gpt2-image-captioning/resolve/077550ae0729f9af280c9d885ea9b0380fc8e815/";
let encoder, decoder, words;
async function weights(name, length) {
  const url = base + name;
  const cache = await self.caches?.open("vetella-vision-v1").catch(() => null);
  let response = await cache?.match(url);
  if (response) return response.arrayBuffer();
  response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(300000),
  });
  if (!response.ok || !response.body)
    throw Error("Could not download the visual model. Check your connection.");
  const reader = response.body.getReader(),
    out = new Uint8Array(length);
  let offset = 0,
    last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.set(value, offset);
    offset += value.length;
    const mb = Math.floor(offset / 1e6);
    if (last !== mb) {
      postMessage({
        message:
          "Downloading " +
          (name.includes("encoder") ? "vision" : "language") +
          " pack · " +
          mb +
          " / " +
          Math.ceil(length / 1e6) +
          " MB",
      });
      last = mb;
    }
  }
  if (offset !== length) throw Error("Incomplete model download. Try again.");
  await cache?.put(url, new Response(out)).catch(() => {});
  return out.buffer;
}
async function load() {
  const vocab = JSON.parse(
    new TextDecoder().decode(await weights("vocab.json", 798156)),
  );
  words = [];
  for (const [word, i] of Object.entries(vocab))
    words[i] = word.replaceAll("Ġ", " ");
  const options = {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "basic",
  };
  encoder = await ort.InferenceSession.create(
    await weights("onnx/encoder_model_quantized.onnx", 87453213),
    options,
  );
  decoder = await ort.InferenceSession.create(
    await weights("onnx/decoder_model_quantized.onnx", 156278186),
    options,
  );
}
async function describe(pixels) {
  if (!decoder) await load();
  const n = 224 * 224,
    input = new Float32Array(n * 3);
  for (let i = 0; i < n; i++)
    for (let channel = 0; channel < 3; channel++)
      input[channel * n + i] = pixels[i * 4 + channel] / 127.5 - 1;
  const { last_hidden_state } = await encoder.run({
    pixel_values: new ort.Tensor("float32", input, [1, 3, 224, 224]),
  });
  const ids = [50256];
  for (let j = 0; j < 25; j++) {
    const data = new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [
      1,
      ids.length,
    ]);
    const { logits } = await decoder.run(
      { input_ids: data, encoder_hidden_states: last_hidden_state },
      ["logits"],
    );
    const last = logits.data.subarray(-50257);
    for (let k = 2; k < ids.length; k++)
      if (ids[k - 2] === ids.at(-2) && ids[k - 1] === ids.at(-1))
        last[ids[k]] = -Infinity;
    let best = 0;
    for (let i = 1; i < last.length; i++) if (last[i] > last[best]) best = i;
    logits.dispose();
    data.dispose();
    if (best === 50256) break;
    ids.push(best);
  }
  last_hidden_state.dispose();
  return ids
    .slice(1)
    .map((i) => words[i])
    .join("")
    .trim();
}
self.onmessage = async (e) => {
  try {
    self.postMessage({ caption: await describe(e.data) });
  } catch (e) {
    self.postMessage({
      error: /download/i.test(e.message)
        ? e.message
        : "Visual analysis could not run. Free device memory or try the cloud option.",
    });
  }
};
