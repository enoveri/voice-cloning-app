// Puts the on-device speech runtime next to the site's own files, so it isn't loaded from another company's server.
import { copyFileSync, mkdirSync } from "node:fs";
const to = "public/pocket/";
mkdirSync(to, { recursive: true });
copyFileSync("node_modules/pocket-tts-fast/dist/worker.js", to + "worker.js");
for (const f of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) copyFileSync("node_modules/onnxruntime-web/dist/" + f, to + f);
copyFileSync("node_modules/phonemizer/dist/phonemizer.js", to+"phonemizer.mjs");
copyFileSync("node_modules/fflate/esm/browser.js",to+"fflate.mjs");
copyFileSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", to+"pdf.worker.min.mjs");
