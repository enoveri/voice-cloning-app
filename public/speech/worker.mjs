import * as ort from "/pocket/ort.wasm.min.mjs";
import { CACHE, files } from "./packs.mjs";
import lug from "./luganda.mjs";
import vocab from "./vocab.mjs";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = self.location.origin + "/pocket/";
const note = (message) => postMessage({ message });
let session, sessionKey, styles, styleKey;
async function download(url) {
  const cache = await self.caches?.open(CACHE).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(240000),
  });
  if (!res.ok || !res.body)
    throw Error(
      "Could not download a model file. Check your connection and retry.",
    );
  const total = Number(res.headers.get("content-length"));
  const reader = res.body.getReader(),
    blocks = [];
  let got = 0,
    last = -1;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    blocks.push(value);
    got += value.length;
    if (got > 110e6) throw Error("Unexpected file size.");
    const mb = Math.floor(got / 1e6);
    if (mb !== last) {
      note(
        "Downloading " +
          mb +
          (total ? " of " + Math.ceil(total / 1e6) : "") +
          " MB",
      );
      last = mb;
    }
  }
  if (got < 100000 || (total && got !== total))
    throw Error("Incomplete download. Please retry.");
  const blob = new Blob(blocks);
  await cache?.put(url, new Response(blob)).catch(() => {});
  return blob.arrayBuffer();
}
const real = (n) => new ort.Tensor("float32", Float32Array.of(n), [1]);
const ids = (a, dims = [1, a.length]) =>
  new ort.Tensor("int64", BigInt64Array.from(a, BigInt), dims);
async function tokenize(text, voice) {
  const { phonemize } = await import("/pocket/phonemizer.mjs");
  const code = voice.startsWith("b") ? "en-gb" : "en-us";
  const words = [];
  for (const phrase of text.split(/([.,;!?…:]+)/u)) {
    if (!phrase.trim()) continue;
    if (/^[.,;!?…:]+$/.test(phrase)) {
      words.push(phrase);
      continue;
    }
    const parts = await phonemize(phrase, code);
    words.push(parts.join(" "));
  }
  const ipa = words
    .join(" ")
    .replace(/ +([.,;!?…:])/g, "$1")
    .replaceAll("tʃ", "ʧ")
    .replaceAll("dʒ", "ʤ")
    .replaceAll("g", "ɡ")
    .replaceAll("oʊ", "O")
    .replaceAll("aɪ", "I")
    .replaceAll("eɪ", "A")
    .replaceAll("aʊ", "W")
    .replaceAll("ɔɪ", "Y")
    .replaceAll("əʊ", "Q")
    .replaceAll("ɜːɹ", "ɜɹ")
    .replaceAll("ɚ", "əɹ");
  return Array.from(ipa, (c) => vocab[c]).filter(Number.isInteger);
}
async function run({ id, lang, voice, text, speed }) {
  const [model, style] = files(id, lang, voice);
  if (sessionKey !== model) {
    if (session) await session.release();
    sessionKey = session = null;
    styles = styleKey = null;
    note("Opening voice pack");
    const buffer = await download(model);
    note("Preparing your device");
    session = await ort.InferenceSession.create(buffer, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    sessionKey = model;
  }
  const feeds = { speed: real(speed) };
  if (id === "tiny") {
    const p = lug.phonemize(text);
    if (!p || p.ids.length > 510)
      throw Error("Use shorter Luganda sentences and write numbers in words.");
    Object.assign(feeds, {
      tokens: ids(p.ids),
      stress: ids(p.stress),
      voice: ids([voice === "M2" ? 1 : 0], [1]),
      pitch_shift: real(0),
      pitch_range: real(1),
    });
  } else {
    if (styleKey !== style) {
      const data = await download(style);
      styles =
        id === "kit"
          ? (await import("/pocket/fflate.mjs")).unzipSync(new Uint8Array(data))
          : new Uint8Array(data);
      styleKey = style;
    }
    const tokens = await tokenize(text, voice);
    if (!tokens.length || tokens.length > 509)
      throw Error("Try a shorter sentence in the selected language.");
    const bytes = id === "kit" ? styles[voice + ".npy"] : styles;
    if (!bytes || bytes.length < 522240)
      throw Error("Could not load the voice style.");
    const start = bytes.length - 522240 + tokens.length * 1024;
    feeds.input_ids = ids([0, ...tokens, 0]);
    feeds.style = new ort.Tensor(
      "float32",
      new Float32Array(bytes.slice(start, start + 1024).buffer),
      [1, 256],
    );
  }
  note("Speaking on this device");
  const out = await session.run(feeds);
  const samples = (out.audio || out.waveform).data.slice();
  if (
    samples.length < 1000 ||
    !samples.every(Number.isFinite) ||
    !samples.some((x) => Math.abs(x) > 0.001)
  )
    throw Error("No speech detected. Try a different voice.");
  postMessage({ samples }, [samples.buffer]);
}
onmessage = (e) =>
  run(e.data).catch((e) => {
    postMessage({
      error: /^(Try|Could|Use|No speech|Incomplete)/.test(e.message)
        ? e.message
        : "Voice pack failed to load or run. Check your connection and free memory, then retry.",
    });
  });
