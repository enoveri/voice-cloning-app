// Resemble AI's free public demo of Chatterbox on Hugging Face. For testing only: shared, with a small daily limit.
import { CORE_LANGUAGES } from "../config";

const SPACE = process.env.NEXT_PUBLIC_TTS_SPACE || "ResembleAI/Chatterbox-Multilingual-TTS-V3";
let connection;

async function generate({ text, sample, language, seed }) {
  const { Client } = await import("@gradio/client");
  connection ||= Client.connect(SPACE);
  let app;
  try { app = await connection; } catch {
    connection = null;
    throw new Error("The speech model can't be reached. Check your connection and try again.");
  }
  let data;
  try {
    ({ data } = await app.predict("/generate_tts_audio", {
      text_input: text, audio_prompt_path_input: sample, language_id_input: language,
      exaggeration_input: 0.5, temperature_input: 0.8, seed_num_input: seed, cfgw_input: 0.5,
    }));
  } catch (e) {
    connection = null;
    if (/quota|exceeded/i.test(String(e?.message))) throw new Error("The test speech model has reached its daily limit on this connection. Try again later.");
    throw new Error("The speech model stopped before finishing. Try again.");
  }
  const res = data?.[0]?.url && (await fetch(data[0].url).catch(() => null));
  if (!res?.ok) throw new Error("The audio could not be downloaded. Try again.");
  return res.blob();
}

export const chatterboxDemo = { id: "chatterbox-demo", provider: "Resemble AI's Chatterbox demo on Hugging Face", maxChars: 280, languages: CORE_LANGUAGES, generate };
