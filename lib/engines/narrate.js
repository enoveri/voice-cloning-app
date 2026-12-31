import { files, CACHE } from "../../public/speech/packs.mjs";
import { split } from "../split";
import { encode, join } from "../audio";
import { sunbird, zonos } from "./hosted.mjs";

export async function cachedFiles() {
  try {
    const pack = await caches.open(CACHE);
    return new Set((await pack.keys()).map((req) => req.url));
  } catch {
    return new Set();
  }
}
export async function removePack(model) {
  const cache = await caches.open(CACHE);
  const urls = new Set(
    model.voices.flatMap(([v]) => files(model.id, model.lang, v)),
  );
  await Promise.all([...urls].map((url) => cache.delete(url)));
}
async function local(worker, spec, progress, signal) {
  return new Promise((resolve, reject) => {
    const done = (error, value) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
      error ? reject(error) : resolve(value);
    };
    const cancel = () => done(Error("Cancelled"));
    const timeout = setTimeout(
      () =>
        done(
          Error(
            "This device took too long. Try a shorter line or a smaller pack.",
          ),
        ),
      300000,
    );
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = () =>
      done(Error("Could not start the speech engine. Try another browser."));
    worker.onmessage = ({ data }) => {
      if (data.message) return progress(data.message);
      if (data.error) return done(Error(data.error));
      done(null, encode(data.samples, 24000, "speech.wav"));
    };
    worker.postMessage(spec);
  });
}
export async function narrate({
  model,
  voice,
  text,
  speed,
  signal,
  progress,
  runtime,
}) {
  const parts = split(text, model.remote ? 180 : 145),
    clips = [];
  if (!parts.length || !/[\p{L}\p{N}]/u.test(text))
    throw Error("Write a sentence to read first.");
  const worker = model.remote
    ? null
    : runtime || new Worker("/speech/worker.mjs", { type: "module" });
  try {
    for (const [i, p] of parts.entries()) {
      signal.throwIfAborted();
      const tell = (s) =>
        progress(
          s + (parts.length > 1 ? " · " + (i + 1) + " of " + parts.length : ""),
        );
      tell(
        model.remote ? "Waiting for the public demo" : "Starting voice pack",
      );
      const clip = worker
        ? await local(
            worker,
            { id: model.id, lang: model.lang, voice, text: p.text, speed },
            tell,
            signal,
          )
        : model.id === "sun"
          ? await sunbird(p.text, signal)
          : await zonos({
              text: p.text,
              language: model.lang,
              voice,
              seed: 42,
              signal,
            });
      clips.push(clip);
    }
    signal.throwIfAborted();
    progress("Finishing audio");
    return await join(
      clips,
      parts.map((p) => p.pause),
    );
  } finally {
    if (!runtime) worker?.terminate();
  }
}
