// Every speech model the studio offers. Free ones are listed here. Premium ones run in supabase/functions/speak and switch on when their key is added.
// `sends` is who receives the recording. The studio always shows it before a model is used for the first time.
import { SUPABASE_KEY, SUPABASE_URL } from "../config";
import { pocketGenerate } from "./pocket";
import { space, SpeechError } from "./space";
import {zonos,zonosLanguages} from "./hosted.mjs";

const CORE = ["en", "sw", "ar", "zh", "da", "nl", "fi", "fr", "de", "el", "he", "hi", "it", "ja", "ko", "ms", "no", "pl", "pt", "ru", "es", "sv", "tr"];
const QWEN = { en: "English", zh: "Chinese", fr: "French", de: "German", ja: "Japanese", ko: "Korean", pt: "Portuguese", ru: "Russian", es: "Spanish" };

export const MODELS = [
  { id: "chatterbox", tier: "free", name: "Chatterbox", by: "Resemble AI", sends: "Resemble AI's public demo on Hugging Face", blurb: "Natural and steady. The best place to start.", daily: true, maxChars: 280, languages: CORE,
    generate: space("ResembleAI/Chatterbox-Multilingual-TTS-V3", "/generate_tts_audio", (a) => ({ text_input: a.text, audio_prompt_path_input: a.sample, language_id_input: a.language, exaggeration_input: 0.5, temperature_input: 0.8, seed_num_input: a.seed, cfgw_input: 0.5 })) },
  { id: "pocket", tier: "free", name: "Pocket", by: "Kyutai", sends: null, blurb: "Runs on your own phone or computer.", device: true, maxChars: 500, languages: ["en"], generate: pocketGenerate },
  { id: "zonos", tier:"free", name:"ZONOS3 Mini", by:"Zyphra", sends:"Zyphra's public demo on Hugging Face", blurb:"Multilingual voice cloning. Use only your own non-sensitive recording.", daily:true, maxChars:200, languages:zonosLanguages,
    generate: async (args) => {try {return await zonos(args)}catch(e){throw new SpeechError(e.name==="TimeoutError"?"ZONOS took too long. Try another model.":"ZONOS could not finish this request. Try again or switch models.")}}},
  { id: "voxcpm", tier: "free", name: "VoxCPM 2", by: "OpenBMB", sends: "OpenBMB's public demo on Hugging Face", blurb: "The most languages. Popular, so expect a queue.", maxChars: 600, languages: [...CORE, "id", "my", "km", "lo", "th", "tl", "vi"],
    generate: space("openbmb/VoxCPM-Demo", "/generate", (a) => ({ text_input: a.text, control_instruction: "", reference_wav_path_input: a.sample, use_prompt_text: false, prompt_text_input: "", cfg_value_input: 2, do_normalize: false, denoise: false })) },
  { id: "qwen", tier: "free", name: "Qwen3 Voice", by: "Alibaba", sends: "Alibaba Qwen's public demo on Hugging Face", blurb: "Expressive, in nine major languages.", daily: true, maxChars: 300, languages: Object.keys(QWEN),
    generate: space("Qwen/Qwen3-TTS", "/generate_voice_clone", (a) => ({ ref_audio: a.sample, ref_text: "", target_text: a.text, language: QWEN[a.language], use_xvector_only: true, model_size: "1.7B" })) },
  { id: "turbo", tier: "free", name: "Chatterbox Turbo", by: "Resemble AI", sends: "Resemble AI's public demo on Hugging Face", blurb: "Quicker, for short English scripts.", daily: true, maxChars: 280, languages: ["en"],
    generate: space("ResembleAI/chatterbox-turbo-demo", "/generate", (a) => ({ text: a.text, audio_prompt_path: a.sample, temperature: 0.8, seed_num: a.seed, min_p: 0, top_p: 0.95, top_k: 1000, repetition_penalty: 1.2, norm_loudness: true })) },
  { id: "elevenlabs", tier: "premium", name: "Eleven v4", by: "ElevenLabs", sends: "ElevenLabs", blurb: "ElevenLabs' newest model, with Luganda and other East African languages.", server: true, languages: ["en", "sw", "lg", "rw", "so", "am", ...CORE.slice(2)] },
  { id: "fal", tier: "premium", name: "Chatterbox Pro", by: "fal.ai", sends: "fal.ai", blurb: "Chatterbox on paid servers, with no shared daily limit.", server: true, languages: CORE },
];

// Asks the `speak` function which premium models have a key. If it can't be reached, they show as not open yet.
export async function loadModels() {
  let live = [];
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/speak`, { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ action: "status" }) });
    live = (await r.json()).engines || [];
  } catch {}
  return MODELS.map((m) => {
    if (!m.server) return { ...m, on: true };
    const e = live.find((x) => x.id === m.id);
    return e ? { ...m, on: true, maxChars: e.maxChars, languages: e.languages, generate: async ({ row, index }) => (await import("../cloud")).speakPart(row.id, index, m.id) } : { ...m, on: false };
  });
}
export const allowed = (m, plan) => m.on && (m.tier === "free" || plan.id !== "free");
