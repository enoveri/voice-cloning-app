// Explicit deployment check. Only synthetic input. Never print keys or provider response bodies.
import { available, produce, providers } from "../lib/free-studio.mjs";
const image =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYxLjE5LjEwMQD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABNAAEBAAAAAAAAAAAAAAAAAAAABwEBAQEAAAAAAAAAAAAAAAAAAAUHEAEAAAAAAAAAAAAAAAAAAAAAEQEAAAAAAAAAAAAAAAAAAAAA/8AAEQgBAAEAAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8AjgDf0sAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/9k=";
function silence() {
  const wav = Buffer.alloc(64044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  return new Blob([wav], { type: "audio/wav" });
}
async function verify(name) {
  const key = process.env["VETELLA_" + name.toUpperCase() + "_FREE_KEY"];
  let status = 0;
  const send = async (...args) => {
    const result = await fetch(...args);
    status = result.status;
    return result;
  };
  const model = await available(name, key, send);
  if (!model) {
    console.log("StudioCheck", name, "catalog", status);
    return;
  }
  try {
    const part =
      name === "groq"
        ? silence()
        : {
            scenes: [{ words: 10, image }],
            language: "English",
            style: "Documentary",
            previous: "",
            context: "Describe the color.",
          };
    await produce(name, key, model, part, AbortSignal.timeout(30000), send);
    console.log("StudioCheck", name, "accepted", status);
  } catch {
    console.log("StudioCheck", name, "unavailable", status);
  }
}
if (
  process.env.VERCEL_ENV === "production" &&
  process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes("[studio-check]")
)
  await Promise.all(providers.map(verify));
