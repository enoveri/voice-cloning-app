// Free public demos on Hugging Face, called from the browser. They are shared, so they can be busy or run out for the day.
export class SpeechError extends Error { constructor(message) { super(message); this.swap = true; } }
const open = new Map();

export function space(id, api, inputs) {
  async function generate(a) {
    const { Client } = await import("@gradio/client");
    const at = process.env.NEXT_PUBLIC_TTS_SPACE || id;
    if (!open.has(id)) open.set(id, Client.connect(at));
    let app;
    try { app = await open.get(id); } catch { open.delete(id); throw new SpeechError("This model can't be reached right now."); }
    let data;
    try { ({ data } = await app.predict(api, inputs(a))); } catch (e) {
      open.delete(id);
      const said = `${e?.title || ""} ${e?.message || ""}`;
      if (/quota|exceeded/i.test(said)) throw new SpeechError("Today's free allowance on your connection has run out. The models marked “daily limit” all share it.");
      if (/busy|queue|full|503/i.test(said)) throw new SpeechError("This model is busy with other people's requests.");
      throw new SpeechError("This model stopped before finishing.");
    }
    const res = data?.[0]?.url && (await fetch(data[0].url).catch(() => null));
    if (!res?.ok) throw new SpeechError(/error/i.test(String(data?.[1] || "")) ? "This model couldn't read this part of the script." : "The audio could not be downloaded.");
    return res.blob();
  }
  return generate;
}
