const zhost = "https://zyphra-zonos3-mini.hf.space";
const shost = "https://damla921-luganda-tts.hf.space";
const langs = {
  ar: "ar",
  zh: "cmn",
  cs: "cs",
  da: "da",
  de: "de",
  el: "el",
  en: "en_us",
  es: "es",
  fi: "fi",
  fr: "fr_fr",
  he: "he",
  hi: "hi",
  hu: "hu",
  id: "id",
  it: "it",
  ja: "ja",
  ko: "ko",
  ms: "ms",
  nl: "nl",
  no: "no",
  pl: "pl",
  pt: "pt_br",
  ru: "ru",
  sv: "sv",
  th: "th",
  tl: "tl",
  tr: "tr",
  vi: "vi",
};
export const zonosLanguages = Object.keys(langs);
export function zonosInput(text, language, seed) {
  if (!Object.hasOwn(langs, language))
    throw Error("Choose a supported ZONOS language.");
  return {
    text,
    language: langs[language],
    seed,
    stream: false,
    format: "wav",
    speaker_mode: "reference",
  };
}
async function request(url, signal, json) {
  const r = await fetch(url, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    ...(json
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(json),
        }
      : {}),
  });
  if (!r.ok)
    throw Error(
      r.status === 429
        ? "The public demo is at its limit. Try again later."
        : "That public demo is unavailable. Try a local narrator.",
    );
  return r;
}
async function audio(r) {
  const blob = await r.blob();
  if (blob.size < 500 || (await blob.slice(0, 4).text()) !== "RIFF")
    throw Error("The demo returned no playable audio. Try again.");
  return blob;
}
export function asDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Could not read the recording."));
    reader.readAsDataURL(blob);
  });
}
export async function zonos({
  text,
  language,
  seed,
  sample,
  voice,
  signal = AbortSignal.timeout(150000),
}) {
  const input = zonosInput(text, language, seed);
  if (sample) {
    input.speaker_audio_base64 = (await asDataUrl(sample)).split(",")[1];
    input.speaker_audio_name = "reference.wav";
  } else input.speaker_embedding_id = voice;
  return audio(await request(zhost + "/v2/generate", signal, input));
}
export async function sunbird(text, signal) {
  const base = shost + "/gradio_api/call/tts_luganda";
  const { event_id } = await (
    await request(base, signal, { data: [text] })
  ).json();
  if (!/^[\da-f]{32}$/i.test(event_id))
    throw Error("Sunbird could not queue your script.");
  const stream = await (await request(base + "/" + event_id, signal)).text();
  const line = stream.match(/event: complete\r?\ndata: (.+)/);
  if (!line)
    throw Error("Sunbird couldn't read this line. Try a shorter sentence.");
  const url = new URL(JSON.parse(line[1])[0].url);
  if (url.origin !== shost || !url.pathname.startsWith("/gradio_api/file="))
    throw Error("The demo returned an unknown audio link.");
  return audio(await request(url.href, signal));
}
