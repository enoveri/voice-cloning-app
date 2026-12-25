// deno test --allow-env --allow-read tests/   (providers are faked; nothing leaves this machine)
import { byId, live, type Copies, Told } from "../supabase/functions/speak/engines.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const clear = () => ["ELEVENLABS_API_KEY", "ELEVENLABS_MODEL", "FAL_KEY", "FAL_MODEL"].forEach((k) => Deno.env.delete(k));
type Hit = { method: string; url: string; body: unknown; key: string | null };
function fake(answer: (h: Hit, n: number) => Response) {
  const hits: Hit[] = [];
  globalThis.fetch = (async (u: string, i: RequestInit = {}) => {
    const hd = new Headers(i.headers);
    const h = { method: i.method || "GET", url: String(u), body: typeof i.body === "string" ? JSON.parse(i.body) : i.body, key: hd.get("xi-api-key") || hd.get("authorization") };
    hits.push(h); return await Promise.resolve(answer(h, hits.length));
  }) as typeof fetch;
  return hits;
}
function store(rows: Record<string, string> = {}): Copies & { rows: Record<string, string> } {
  return { rows, find: (v) => Promise.resolve(rows[v] || null), save: (v, _e, id) => { if (rows[v]) return Promise.resolve(false); rows[v] = id; return Promise.resolve(true); },
    drop: (v) => { delete rows[v]; return Promise.resolve(); }, oldest: (_e, x) => { const k = Object.keys(rows).find((r) => r !== x); return Promise.resolve(k ? { voice_id: k, external_id: rows[k] } : null); } };
}
const ask = (copies: Copies, language = "lg") => ({ text: "Oli otya", language, seed: 7, voiceId: "aaaaaaaa-1", copies, sample: () => Promise.resolve(new Blob(["RIFF"])), sampleUrl: () => Promise.resolve("https://private/sample.wav") });
const told = async (p: Promise<unknown>) => { try { await p; } catch (e) { if (e instanceof Told) return e.message; throw e; } throw new Error("should have failed"); };

Deno.test("each key switches on its own model", () => {
  clear(); eq(live().length, 0); eq(byId("elevenlabs"), null);
  Deno.env.set("FAL_KEY", "f"); eq(live().map((e) => e.id), ["fal"]); eq(byId("fal")!.languages.includes("lg"), false); eq(byId("elevenlabs"), null);
  Deno.env.set("ELEVENLABS_API_KEY", "e"); eq(live().map((e) => e.id), ["elevenlabs", "fal"]); eq(byId("elevenlabs")!.languages.includes("lg"), true); eq(new Set(byId("elevenlabs")!.languages).size, 27);
});
Deno.test("elevenlabs clones once, then speaks", async () => {
  clear(); Deno.env.set("ELEVENLABS_API_KEY", "secret-e");
  const s = store(), hits = fake((h) => h.url.endsWith("/voices/add") ? Response.json({ voice_id: "x1", requires_verification: false }) : new Response("mp3"));
  await live()[0].speak(ask(s)); await live()[0].speak(ask(s));
  eq(hits.map((h) => h.url.replace("https://api.elevenlabs.io/v1", "")), ["/voices/add", "/text-to-dialogue?output_format=mp3_44100_128", "/text-to-dialogue?output_format=mp3_44100_128"]);
  eq(hits[1].body, { model_id: "eleven_v4", language_code: "lg", seed: 7, inputs: [{ text: "Oli otya", voice_id: "x1" }] }); eq(hits[1].key, "secret-e");
});
Deno.test("full voice slots free the oldest clone", async () => {
  const s = store({ old: "ext-old" });
  const hits = fake((h, n) => n === 1 ? Response.json({ detail: { status: "voice_limit_reached", message: "You have reached your maximum amount of custom voices" } }, { status: 400 }) : h.method === "DELETE" ? Response.json({ status: "ok" }) : h.url.endsWith("add") ? Response.json({ voice_id: "x2" }) : new Response("mp3"));
  await live()[0].speak(ask(s)); eq(hits[1].url, "https://api.elevenlabs.io/v1/voices/ext-old"); eq(s.rows, { "aaaaaaaa-1": "x2" });
});
Deno.test("a clone missing at elevenlabs is made again", async () => {
  const s = store({ "aaaaaaaa-1": "lost" });
  fake((h, n) => n === 1 ? Response.json({ detail: { code: "voice_not_found" } }, { status: 404 }) : h.url.endsWith("add") ? Response.json({ voice_id: "x3" }) : new Response("mp3"));
  await live()[0].speak(ask(s)); eq(s.rows["aaaaaaaa-1"], "x3");
});
Deno.test("two first requests at once keep one clone", async () => {
  const s = store(); let first = true; const find = s.find; s.find = (v, e) => first ? (first = false, Promise.resolve(null)) : find(v, e);
  const hits = fake((h) => { if (h.url.endsWith("add")) { s.rows["aaaaaaaa-1"] = "winner"; return Response.json({ voice_id: "loser" }); } return h.method === "DELETE" ? Response.json({}) : new Response("mp3"); });
  await live()[0].speak(ask(s)); eq(hits[1].url.endsWith("/voices/loser"), true); eq((hits[2].body as { inputs: { voice_id: string }[] }).inputs[0].voice_id, "winner");
});
Deno.test("provider errors never reach people", async () => {
  for (const status of [401, 402, 403, 422, 429, 500]) {
    fake(() => Response.json({ detail: { code: "x", message: "secret-e raw provider text" } }, { status }));
    const m = await told(live()[0].speak(ask(store({ "aaaaaaaa-1": "v" })))); if (/secret|raw/.test(m)) throw new Error(m);
  }
});
Deno.test("fal sends the private link and the language", async () => {
  clear(); Deno.env.set("FAL_KEY", "secret-f");
  const hits = fake((h) => h.method === "POST" ? Response.json({ audio: { url: "https://fal.media/a.wav" } }) : new Response("wav"));
  eq(new TextDecoder().decode(await live()[0].speak(ask(store(), "sw"))), "wav");
  eq(hits[0].url, "https://fal.run/fal-ai/chatterbox/text-to-speech/multilingual"); eq(hits[0].key, "Key secret-f");
  const b = hits[0].body as Record<string, unknown>; eq([b.voice, b.custom_audio_language, b.text], ["https://private/sample.wav", "swahili", "Oli otya"]); eq(hits[1].key, null);
});
Deno.test("browser and server split scripts the same way", async () => {
  eq(await Deno.readTextFile("lib/split.js"), await Deno.readTextFile("supabase/functions/speak/split.js"));
});
