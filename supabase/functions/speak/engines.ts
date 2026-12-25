// Speech providers. The one whose key is present is used; SPEECH_ENGINE ("elevenlabs" or "fal") chooses if both are.
// Nothing a provider returns, and no key, is ever passed on to the browser. Details go to the function log only.
export class Told extends Error {}
export type Ask = { text: string; language: string; seed: number; voiceId: string; sample: () => Promise<Blob>; sampleUrl: () => Promise<string>; copies: Copies };
export type Copies = {
  find(voiceId: string, engine: string): Promise<string | null>;
  save(voiceId: string, engine: string, externalId: string): Promise<boolean>; // false if another request saved one first
  drop(voiceId: string, engine: string): Promise<void>; // also queues the provider's copy for removal
  oldest(engine: string, except: string): Promise<{ voice_id: string; external_id: string } | null>;
};
export type Engine = { id: string; provider: string; maxChars: number; languages: string[]; speak(a: Ask): Promise<Uint8Array>; erase(externalId: string): Promise<boolean> };

const env = (k: string) => Deno.env.get(k) || "";
const BUSY = "The speech service is busy. Wait a moment, then carry on.";
const DOWN = "The speech service isn't available right now. Try again later.";
const CORE = ["en", "sw", "ar", "zh", "da", "nl", "fi", "fr", "de", "el", "he", "hi", "it", "ja", "ko", "ms", "no", "pl", "pt", "ru", "es", "sv", "tr"];

async function send(url: string, init: RequestInit, ms = 120000) {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); } catch (e) {
    console.error("speech provider unreachable", new URL(url).host, (e as Error).name);
    throw new Told(BUSY);
  }
}

// ---- ElevenLabs: makes an instant clone the first time a voice is used, then keeps it until the voice is deleted.
const EL = "https://api.elevenlabs.io/v1";
const elHeaders = () => ({ "xi-api-key": env("ELEVENLABS_API_KEY") });
async function elProblem(r: Response) {
  const d = (await r.json().catch(() => null))?.detail;
  const said = [d?.code, d?.status, d?.type, typeof d === "string" ? d : d?.message].filter(Boolean).join(" ").slice(0, 300);
  console.error("elevenlabs", r.status, said);
  return { status: r.status, code: String(d?.code || d?.status || ""), said };
}
const slotsFull = (p: { status: number; said: string }) => p.status >= 400 && p.status < 500 && /voice[ _]limit|maximum (amount|number) of (custom )?voices|voice[ _]slots?/i.test(p.said);

async function clone(a: Ask): Promise<string> {
  const sample = await a.sample();
  for (let turn = 0; turn < 3; turn++) {
    const form = new FormData();
    form.set("name", `Vetella ${a.voiceId.slice(0, 8)}`); // no personal names leave the app
    form.append("files", sample, "sample.wav");
    const r = await send(`${EL}/voices/add`, { method: "POST", headers: elHeaders(), body: form });
    if (r.ok) {
      const made = await r.json();
      if (made.requires_verification) {
        await elevenlabs.erase(made.voice_id);
        throw new Told("The speech service couldn't accept this recording. Record the voice again, reading the passage on screen.");
      }
      if (await a.copies.save(a.voiceId, "elevenlabs", made.voice_id)) return made.voice_id;
      await elevenlabs.erase(made.voice_id);
      const theirs = await a.copies.find(a.voiceId, "elevenlabs");
      if (theirs) return theirs;
      throw new Told(BUSY);
    }
    const p = await elProblem(r);
    if (!slotsFull(p)) {
      if (p.status === 400 || p.status === 422) throw new Told("The speech service couldn't use this recording. Record the voice again in a quiet room.");
      throw new Told(p.status === 429 ? BUSY : DOWN);
    }
    // Every voice slot is taken: free the one used longest ago. It is made again when its owner next needs it.
    const old = await a.copies.oldest("elevenlabs", a.voiceId);
    if (!old || !(await elevenlabs.erase(old.external_id))) throw new Told(BUSY);
    await a.copies.drop(old.voice_id, "elevenlabs");
  }
  throw new Told(BUSY);
}

const elevenlabs: Engine = {
  id: "elevenlabs", provider: "ElevenLabs", maxChars: 1900,
  languages: ["en", "sw", "lg", "rw", "so", "am", ...CORE.slice(2)],
  async speak(a) {
    for (let turn = 0; turn < 2; turn++) {
      const voice = (await a.copies.find(a.voiceId, "elevenlabs")) || (await clone(a));
      const r = await send(`${EL}/text-to-dialogue?output_format=mp3_44100_128`, {
        method: "POST", headers: { ...elHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ model_id: env("ELEVENLABS_MODEL") || "eleven_v4", language_code: a.language, seed: a.seed, inputs: [{ text: a.text, voice_id: voice }] }),
      });
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
      const p = await elProblem(r);
      // The clone was removed at ElevenLabs: forget it here and make a new one, once.
      if (turn === 0 && (p.status === 404 || /voice_not_found|voice_does_not_exist/i.test(p.said))) { await a.copies.drop(a.voiceId, "elevenlabs"); continue; }
      throw new Told(p.status === 429 || p.status >= 500 ? BUSY : p.status === 422 || p.status === 400 ? "The speech service couldn't read this part of the script. Reword it and start again." : DOWN);
    }
    throw new Told(BUSY);
  },
  async erase(id) {
    const r = await send(`${EL}/voices/${encodeURIComponent(id)}`, { method: "DELETE", headers: elHeaders() }, 15000);
    if (r.ok || r.status === 404) return true;
    const p = await elProblem(r);
    return /voice_not_found|voice_does_not_exist/i.test(p.said);
  },
};

// ---- fal.ai: Chatterbox Multilingual. Reads the recording from a short-lived private link each time and keeps no clone.
const FAL_LANGUAGE: Record<string, string> = { en: "english", ar: "arabic", da: "danish", de: "german", el: "greek", es: "spanish", fi: "finnish", fr: "french", he: "hebrew", hi: "hindi", it: "italian", ja: "japanese", ko: "korean", ms: "malay", nl: "dutch", no: "norwegian", pl: "polish", pt: "portuguese", ru: "russian", sv: "swedish", sw: "swahili", tr: "turkish", zh: "chinese" };
const fal: Engine = {
  id: "fal", provider: "Chatterbox on fal.ai", maxChars: 280, languages: CORE,
  async speak(a) {
    const r = await send(`https://fal.run/${env("FAL_MODEL") || "fal-ai/chatterbox/text-to-speech/multilingual"}`, {
      method: "POST", headers: { Authorization: `Key ${env("FAL_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: a.text, voice: await a.sampleUrl(), custom_audio_language: FAL_LANGUAGE[a.language], exaggeration: 0.5, temperature: 0.8, cfg_scale: 0.5, seed: a.seed }),
    });
    if (!r.ok) {
      console.error("fal", r.status, (await r.text()).slice(0, 300));
      throw new Told(r.status === 429 || r.status >= 500 ? BUSY : r.status === 422 ? "The speech service couldn't use this recording or script. Try a clearer recording." : DOWN);
    }
    const url = (await r.json())?.audio?.url;
    if (!/^https:\/\//.test(url || "")) throw new Told(BUSY);
    const audio = await send(url, {}, 60000);
    if (!audio.ok) throw new Told(BUSY);
    return new Uint8Array(await audio.arrayBuffer());
  },
  erase: () => Promise.resolve(true),
};

const ALL: [Engine, string][] = [[elevenlabs, "ELEVENLABS_API_KEY"], [fal, "FAL_KEY"]];
export const byId = (id: string) => ALL.find(([e, key]) => e.id === id && env(key))?.[0] || null;
export function active(): Engine | null {
  const wanted = env("SPEECH_ENGINE").trim().toLowerCase();
  if (wanted) return byId(wanted);
  return ALL.find(([, key]) => env(key))?.[0] || null;
}
