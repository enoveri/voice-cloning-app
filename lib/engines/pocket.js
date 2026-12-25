// Kyutai's Pocket TTS, running on the visitor's own device. Nothing is sent anywhere. The model is downloaded once and kept by the browser.
import { SpeechError } from "./space";
export const POCKET_MB = 175;
const SAVED = "vetella-pocket";
let tts, loading;
const voices = new Map();

export const pocketSaved = () => { try { return localStorage.getItem(SAVED) === "1"; } catch { return false; } };
// `tell` hears { got, all, cached } while files arrive.
export function preparePocket(tell = () => {}) {
  loading ||= (async () => {
    const { PocketTTS } = await import("pocket-tts-fast");
    const base = `${location.origin}/pocket/`;
    tts = new PocketTTS({ language: "english", workerUrl: `${base}worker.js`, ortBaseUrl: base });
    const seen = {};
    await tts.load((e) => {
      if (e.type !== "progress") return;
      seen[e.label] = e.loaded;
      tell({ got: Object.values(seen).reduce((a, b) => a + b, 0), all: 126e6, cached: e.fromCache });
    });
    try { localStorage.setItem(SAVED, "1"); } catch {}
  })().catch((e) => {
    console.error(e);
    tts?.destroy(); tts = loading = null; voices.clear();
    throw new SpeechError("The on-device model couldn't start. Check your connection and free space, then try again.");
  });
  return loading;
}
async function generate({ text, sample, voiceId, tell }) {
  await preparePocket((p) => tell(p.cached ? "Opening the model" : `Downloading the model, ${Math.min(99, Math.round((p.got / p.all) * 100))}%`));
  try {
    const { chunksToWavBlob, decodeAudioFile } = await import("pocket-tts-fast");
    if (!voices.has(voiceId)) {
      tell("Learning the voice");
      const { audio, sampleRate } = await decodeAudioFile(sample);
      voices.set(voiceId, await tts.cloneVoice(audio, { inputSampleRate: sampleRate, name: voiceId }));
    }
    tell("Speaking on your device");
    const chunks = [];
    await tts.generate(text, { voice: voices.get(voiceId), onChunk: (pcm) => chunks.push(pcm) });
    if (!chunks.length) throw new Error("no audio");
    return chunksToWavBlob(chunks);
  } catch (e) {
    console.error(e);
    throw new SpeechError("Your device couldn't finish this one. Close other apps, or pick another model.");
  }
}
export const pocketGenerate = generate;
