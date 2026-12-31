import { narrators } from "@/lib/engines/narrators.mjs";
import { narrate } from "@/lib/engines/narrate";
import { pocketGenerate } from "@/lib/engines/pocket";
import { voiceSample } from "@/lib/cloud";
import { join, toMp3 } from "@/lib/audio";
import { split } from "@/lib/split";
import { passages } from "@/lib/story.mjs";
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
export function plan(row, settings) {
  let text = row.text.trim();
  for (const line of settings.dictionary.split("\n")) {
    const [find, as] = line.split("=").map((s) => s.trim());
    if (!find || !as) continue;
    text = text.replaceAll(find, () => as);
    if (text.length > 1800000 || text.length > row.text.length * 4 + 100)
      throw Error("Shorten your pronunciation substitutions.");
  }
  const id = row.voice || settings.voice;
  return {
    signature: JSON.stringify([
      row.text,
      id,
      settings.speed,
      settings.dictionary,
    ]),
    id,
    parts: settings.film ? [text] : passages(text),
  };
}
export function usable(row, settings, cache) {
  const entry = cache[row.id];
  return entry &&
    entry.signature ===
      JSON.stringify([
        row.text,
        row.voice || settings.voice,
        settings.speed,
        settings.dictionary,
      ])
    ? entry
    : null;
}
export function mp3(take) {
  return new Blob(
    take.parts.map((p) => p.blob),
    { type: "audio/mpeg" },
  );
}
export function reader(options, signal) {
  let runtime, sample, id;
  return {
    stop() {
      runtime?.terminate();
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
        runtime ||= new Worker("/speech/worker.mjs", { type: "module" });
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
      return { blob, seconds: audio.seconds };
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
