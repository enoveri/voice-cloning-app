import { narrators } from "@/lib/engines/narrators.mjs";
import { narrate } from "@/lib/engines/narrate";
import { pocketGenerate } from "@/lib/engines/pocket";
import { voiceSample } from "@/lib/cloud";
import { join, toMp3 } from "@/lib/audio";
import { split } from "@/lib/split";

import { saveFile, fileName } from "@/lib/save";
export const presets = narrators
  .filter((m) => !m.remote)
  .flatMap((model) =>
    model.voices.map(([voice, name]) => ({
      id: model.id + "-" + voice,
      voice,
      name,
      model,
      lang: model.lang,
      mb: model.size,
    })),
  );
export function instruments(voices) {
  return [
    ...presets,
    ...voices
      .filter((v) => v.relationship === "self" && v.consent_method === "spoken")
      .map((v) => ({ id: v.id, owner: v, name: v.name, lang: "en", mb: 175 })),
  ];
}
export function mp3(take) {
  return new Blob(
    take.parts.map((p) => p.blob),
    { type: "audio/mpeg" },
  );
}
export function reader(options, signal) {
  let sample, id;
  const runtimes = new Map();
  const limit = (navigator.deviceMemory || 4) >= 6 ? 2 : 1;
  return {
    stop() {
      for (const worker of runtimes.values()) worker.terminate();
      runtimes.clear();
    },
    async run(text, voice, speed, progress) {
      signal.throwIfAborted();
      const v = options.find((o) => o.id === voice);
      if (!v)
        throw Error("Choose an available narrator for this chapter or scene.");
      let audio;
      if (v.owner) {
        if (id !== voice) {
          sample = await voiceSample(v.owner);
          id = voice;
        }
        const lines = split(text, 220),
          clips = [];
        for (const p of lines) {
          signal.throwIfAborted();
          clips.push(
            await pocketGenerate({
              text: p.text,
              sample,
              voiceId: v.id,
              tell: progress,
            }),
          );
        }
        audio = await join(
          clips,
          lines.map((p) => p.pause),
        );
      } else {
        const key = v.model.id;
        if (!runtimes.has(key)) {
          if (runtimes.size >= limit) {
            const oldest = runtimes.keys().next().value;
            runtimes.get(oldest).terminate();
            runtimes.delete(oldest);
          }
          runtimes.set(
            key,
            new Worker("/speech/worker.mjs", { type: "module" }),
          );
        }
        const runtime = runtimes.get(key);
        audio = await narrate({
          ...v,
          text,
          speed: +speed,
          signal,
          progress,
          runtime,
        });
      }
      signal.throwIfAborted();
      const blob = await toMp3(audio.samples, audio.rate);
      // Include encoder padding in passage seek positions (128 kbit/s CBR).
      return { blob, seconds: blob.size / 16000 };
    },
  };
}
// Each local project has a dedicated prefix. Commit audio a passage at a time.
export { localData } from "@/lib/media-local";
export async function archiveBook(doc, rows, cache, signal, tell) {
  const { Zip, ZipPassThrough, strToU8 } = await import("fflate");
  const blocks = [];
  let error;
  const zip = new Zip((e, chunk) => {
    if (e) error = e;
    else blocks.push(chunk);
  });
  const manifest = [];
  for (const [i, row] of rows.entries()) {
    signal.throwIfAborted();
    tell("Packaging chapter " + (i + 1) + " / " + rows.length);
    const name =
      String(i + 1).padStart(3, "0") + " " + fileName(row.title, "mp3");
    const entry = new ZipPassThrough(name);
    zip.add(entry);
    const take = cache[row.id];
    for (const [j, part] of take.parts.entries()) {
      entry.push(
        new Uint8Array(await part.blob.arrayBuffer()),
        j === take.parts.length - 1,
      );
    }
    manifest.push({ file: name, title: row.title, seconds: take.seconds });
  }
  const index = new ZipPassThrough("chapters.json");
  zip.add(index);
  index.push(strToU8(JSON.stringify(manifest, null, 2)), true);
  zip.end();
  if (error) throw error;
  saveFile(
    new Blob(blocks, { type: "application/zip" }),
    fileName(doc.title, "zip"),
  );
}
