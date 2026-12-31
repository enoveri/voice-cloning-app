import { choices } from "../../public/speech/packs.mjs";
export const narrators = [
  {
    id: "tiny",
    name: "Tiny Voca LG",
    lang: "lg",
    size: 22,
    detail:
      "Two Luganda voices. Best with short sentences and numbers written in words.",
    provider: "Henry Hale",
  },
  {
    id: "kit",
    name: "Kitten TTS 2 Nano",
    lang: "en",
    size: 23,
    detail: "Ten English voices for fast drafts and lightweight narration.",
    provider: "KittenML",
  },
  {
    id: "kok",
    name: "Kokoro 82M",
    lang: "en",
    size: 93,
    detail: "Twelve US and British voices for stories, lessons and promos.",
    provider: "ONNX Community",
  },
  {
    id: "sun",
    name: "Sunbird Tacotron 2",
    lang: "lg",
    remote: true,
    detail: "Compare a second Luganda reading without a model download.",
    provider: "damla921’s public Luganda TTS demo on Hugging Face",
    voices: [["lug", "Luganda narrator"]],
  },
  {
    id: "zonos",
    name: "ZONOS3 Mini",
    lang: "en",
    remote: true,
    detail: "English narration using a supplied studio voice.",
    provider: "Zyphra’s public ZONOS3 Mini demo on Hugging Face",
    voices: [
      ["default_853b30a7338f306e", "American · Female"],
      ["default_7fe076568a17f68e", "American · Male"],
      ["default_43a38d87b562b77a", "British · Female"],
    ],
  },
].map((m) => ({ ...m, voices: m.voices || choices(m.id, m.lang) }));
export function recommend(lang, goal, ready = []) {
  const all = narrators.filter((m) => m.lang === lang);
  if (goal === "quality" && lang === "en")
    return all.find((m) => m.id === "kok");
  return (
    all.find((m) => !m.remote && ready.includes(m.id)) ||
    all.find((m) => !m.remote)
  );
}
export function alternate(model, ready) {
  return narrators
    .filter((m) => m.lang === model.lang && m.id !== model.id)
    .sort(
      (a, b) =>
        Number(!!a.remote) - Number(!!b.remote) ||
        Number(ready.includes(b.id)) - Number(ready.includes(a.id)),
    )[0];
}
