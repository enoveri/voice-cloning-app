import { decode, toMp3 } from "@/lib/audio";
import { voiceSample } from "@/lib/cloud";
import { pocketGenerate } from "@/lib/engines/pocket";

export function mp3(value) {
  const str = atob(value);
  return new Blob([Uint8Array.from(str, (c) => c.charCodeAt(0))], {
    type: "audio/mpeg",
  });
}
export async function prepare(blob, demo) {
  if (blob.size > 12000000) throw Error("Use a file under 12 MB.");
  const {
    parts: [samples],
    rate,
  } = await decode([blob]);
  if (samples.length < rate * 0.4 || !samples.some((n) => Math.abs(n) > 0.003))
    throw Error("Choose a clear, audible recording.");
  if (!demo && samples.length > rate * 59)
    throw Error("Keep each delivery under 59 seconds.");
  const output = await toMp3(demo ? samples.slice(0, rate * 8) : samples, rate);
  const bytes = new Uint8Array(await output.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export async function generate(voice, text, tell) {
  if (!voice || !text.trim() || text.length > 500)
    throw Error("Choose your own voice and enter a short script.");
  const wav = await pocketGenerate({
    text,
    voiceId: voice.id,
    sample: await voiceSample(voice),
    tell,
  });
  return prepare(wav, false);
}
