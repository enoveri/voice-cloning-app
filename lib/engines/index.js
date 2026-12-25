// The speech model is one swappable part. The `speak` function (supabase/functions/speak) reports which paid
// provider is switched on. If none is, the free test model is used from the browser.
// An engine has: id, provider, maxChars, languages, and generate({ row, index, text, sample, language, seed }) returning a Blob.
import { chatterboxDemo } from "./chatterbox-demo";
import { SUPABASE_KEY, SUPABASE_URL } from "../config";

async function status() {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/speak`, { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ action: "status" }) });
  if (!r.ok) throw new Error();
  return (await r.json()).engine;
}
// Never falls back to the test model when the answer is unknown: that could send a recording to a provider the speaker wasn't told about.
export async function loadEngine() {
  let on;
  try { on = await status().catch(status); } catch { throw new Error("The speech model can't be reached. Check your connection and try again."); }
  if (!on) return chatterboxDemo;
  const { speakPart } = await import("../cloud");
  return { ...on, server: true, generate: ({ row, index }) => speakPart(row.id, index, on.id) };
}
