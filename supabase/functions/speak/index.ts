// Speech through a paid provider, with the provider's key kept here. Callers are checked against their Supabase sign-in.
// ELEVENLABS_API_KEY and FAL_KEY each switch on their own premium model, for people on a paid plan.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { byId, live, type Copies, Told } from "./engines.ts";
import { split } from "./split.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const files = db.storage.from("audio");
const ORIGINS = ["https://voice.vetelladata.com", "http://localhost:3000"];

// deno-lint-ignore no-explicit-any
async function ok(q: PromiseLike<{ data: any; error: any }>) {
  const { data, error } = await q;
  if (error?.code === "P0001") throw new Told(error.message);
  if (error) throw error;
  return data;
}
const copies: Copies = {
  async find(voice, engine) {
    const row = await ok(db.from("engine_voices").update({ last_used: new Date().toISOString() }).eq("voice_id", voice).eq("engine", engine).select("external_id").maybeSingle());
    return row?.external_id ?? null;
  },
  async save(voice, engine, id) {
    const { error } = await db.from("engine_voices").insert({ voice_id: voice, engine, external_id: id });
    if (error && error.code !== "23505") { await db.from("engine_trash").insert({ engine, external_id: id }); throw error; }
    return !error;
  },
  drop: (voice, engine) => ok(db.from("engine_voices").delete().eq("voice_id", voice).eq("engine", engine)),
  oldest: (engine, except) => ok(db.from("engine_voices").select("voice_id, external_id").eq("engine", engine).neq("voice_id", except).order("last_used").limit(1).maybeSingle()),
};

// Removes provider copies that were queued when a voice or account was deleted.
async function tidy(limit = 5) {
  const rows = await ok(db.from("engine_trash").select("engine, external_id").order("added_at").limit(limit));
  for (const t of rows) {
    const gone = await byId(t.engine)?.erase(t.external_id).catch(() => false);
    if (gone) await ok(db.from("engine_trash").delete().eq("engine", t.engine).eq("external_id", t.external_id));
  }
}

async function part(user: string, body: Record<string, unknown>) {
  const engine = byId(String(body.engine));
  if (!engine) throw new Told("This model isn't available right now. Choose another.");
  // Checked here as well as in the app, because every request to a premium model costs money.
  const p = await ok(db.from("profiles").select("plan, plan_until").eq("id", user).maybeSingle());
  if (!p || p.plan === "free" || (p.plan_until && Date.parse(p.plan_until) < Date.now())) throw new Told("Premium models come with the Creator and Business plans.");
  const o = await ok(db.from("voiceovers").select("id, script, language, voice_id").eq("id", String(body.id)).eq("user_id", user).eq("status", "started").maybeSingle());
  if (!o) throw new Told("This voiceover has expired. Discard it and start again.");
  const v = await ok(db.from("voices").select("id, sample_path").eq("id", o.voice_id).eq("user_id", user).eq("status", "ready").maybeSingle());
  if (!v) throw new Told("That voice has been deleted. Choose another.");
  if (!engine.languages.includes(o.language)) throw new Told("This model doesn't speak that language. Choose another.");
  // The script comes from the database, never from the request, so nobody can generate more than they were allowed.
  const parts = split(o.script, engine.maxChars);
  const i = Number(body.index);
  if (!Number.isInteger(i) || i < 0 || i >= parts.length) throw new Told("That part of the script doesn't exist.");
  await ok(db.rpc("claim_part", { p_user: user, p_id: o.id, p_parts: parts.length }));
  const audio = await engine.speak({
    text: parts[i].text, language: o.language, seed: (parseInt(o.id.slice(0, 7), 16) % 1e6) + 1, voiceId: v.id, copies,
    sample: async () => new Blob([await (await ok(files.download(v.sample_path))).arrayBuffer()], { type: "audio/wav" }),
    sampleUrl: async () => (await ok(files.createSignedUrl(v.sample_path, 600))).signedUrl,
  });
  await ok(db.rpc("served_part", { p_id: o.id, p_chars: parts[i].text.length }));
  return audio;
}

async function forget(user: string, body: Record<string, unknown>) {
  let q = db.from("voices").select("id").eq("user_id", user);
  if (!body.all) q = q.eq("id", String(body.voice));
  const ids = (await ok(q)).map((v: { id: string }) => v.id);
  if (!ids.length) return;
  const held = await ok(db.from("engine_voices").select("voice_id, engine, external_id").in("voice_id", ids));
  for (const h of held) {
    const engine = byId(h.engine);
    // If that provider's key has since been removed, the copy is queued and erased once the key is back.
    if (engine && !(await engine.erase(h.external_id))) throw new Told("The speech service couldn't remove its copy of this voice. Try again in a few minutes.");
    await copies.drop(h.voice_id, h.engine);
    if (engine) await ok(db.from("engine_trash").delete().eq("engine", h.engine).eq("external_id", h.external_id));
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const cors = { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Not found" }, 404);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "status") {
      return reply({ engine: null, engines: live().map((e) => ({ id: e.id, maxChars: e.maxChars, languages: e.languages })) });
    }
    const { data } = await db.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer /, ""));
    if (!data?.user) return reply({ error: "Please sign in again." }, 401);
    if (body.action === "part") {
      const audio = await part(data.user.id, body);
      await tidy(2).catch((e) => console.error("tidy", e?.message));
      return new Response(audio, { headers: { ...cors, "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
    }
    if (body.action === "forget") { await forget(data.user.id, body); await tidy().catch((e) => console.error("tidy", e?.message)); return reply({ ok: true }); }
    return reply({ error: "Not found" }, 404);
  } catch (e) {
    if (e instanceof Told) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "The speech service had a problem. Try again in a moment." }, 500);
  }
});
