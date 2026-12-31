const names = {
  en: "eleanor martha serena iris grace edith otis vincent max danny",
};
const kokoro =
  "af_heart af_bella af_nicole af_sarah am_adam am_michael am_fenrir am_echo bf_emma bf_isabella bm_george bm_daniel".split(
    " ",
  );
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function choices(id, lang) {
  if (id === "tiny" && lang === "lg")
    return [
      ["F2", "F2 · Female"],
      ["M2", "M2 · Male"],
    ];
  if (id === "kit" && names[lang])
    return names[lang].split(" ").map((v) => [v, title(v)]);
  if (id === "kok" && lang === "en")
    return kokoro.map((v) => [
      v,
      title(v.slice(3)) + " · " + (v.startsWith("b") ? "UK" : "US"),
    ]);
  return [];
}
const repo = {
  tiny: "henryhale/tiny-voca-lg/resolve/e9af16e91b2839fed080035fba85af0e058ea9c8/",
  kit: "KittenML/kitten-tts-2-nano/resolve/0843ae614780b04e4260c91b601e374c4b81250d/",
  kok: "onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/",
};
export const CACHE = "vetella-narrators-v1";
export function files(id, lang, voice) {
  if (!choices(id, lang).some(([v]) => v === voice))
    throw Error("Pick a supported narrator.");
  const names =
    id === "tiny"
      ? ["model.onnx"]
      : id === "kit"
        ? ["kitten_tts_2_nano_" + lang + ".onnx", "voices_" + lang + ".npz"]
        : ["onnx/model_quantized.onnx", "voices/" + voice + ".bin"];
  return names.map((n) => "https://huggingface.co/" + repo[id] + n);
}
