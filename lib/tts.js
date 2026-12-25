// Free, shared demo of Chatterbox (MIT licence). Called from the visitor's browser, no key needed.
const SPACE = process.env.NEXT_PUBLIC_TTS_SPACE || "ResembleAI/Chatterbox-Multilingual-TTS-V3";
let connection;

export async function generate({ text, sample, language, seed }) {
  const { Client } = await import("@gradio/client");
  connection ||= Client.connect(SPACE);
  let app;
  try { app = await connection; } catch {
    connection = null;
    throw new Error("The free voice model can't be reached right now. Check your connection and try again.");
  }
  try {
    const { data } = await app.predict("/generate_tts_audio", {
      text_input: text, audio_prompt_path_input: sample, language_id_input: language,
      exaggeration_input: 0.5, temperature_input: 0.8, seed_num_input: seed, cfgw_input: 0.5,
    });
    if (!data?.[0]?.url) throw new Error("No audio came back. Please try again.");
    const res = await fetch(data[0].url);
    if (!res.ok) throw new Error("The audio could not be downloaded. Please try again.");
    return await res.blob();
  } catch (e) {
    connection = null;
    const m = String(e?.message || "");
    if (/quota|exceeded/i.test(m)) throw new Error("The free limit has been used up for now. Try again later.");
    throw new Error(m || "The voice model could not finish. Please try again.");
  }
}
