import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";

// People stay signed in on a device until they sign out there. The session is renewed on its own.
export const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const files = db.storage.from("audio");

// Messages raised on purpose by the database (P0001) are written for people. Everything else is not.
function check({ data, error }) {
  if (!error) return data;
  if (error.code === "P0001") throw new Error(error.message);
  console.error(error);
  throw new Error("That didn't go through. Check your connection and try again.");
}
const call = async (name, args) => check(await db.rpc(name, args));

// `name` is what people see, and is the title they chose. `speaker` is the name given with the consent.
const named = (v) => ({ ...v, speaker: v.name, name: v.title || v.name });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Phones drop connections, so an upload gets three tries. "Already exists" means an earlier try did arrive.
async function upload(path, body, contentType) {
  for (let turn = 1; ; turn++) {
    const r = await files.upload(path, body, { contentType });
    if (!r.error || /exists|duplicate/i.test(r.error.message) || r.error.statusCode === "409") return;
    if (turn === 3) check(r);
    await wait(turn * 1500);
  }
}

export async function loadAccount() {
  const [voices, voiceovers, usage, profile, plans, interest, open, isAdmin] = await Promise.all([
    db.from("voices").select("*").eq("status", "ready").order("created_at", { ascending: false }),
    db.from("voiceovers").select("*").eq("status", "done").order("created_at", { ascending: false }).limit(200),
    db.rpc("my_usage").single(),
    db.from("profiles").select("*").single(),
    db.from("plans").select("*").order("sort"),
    db.from("plan_interest").select("plan"),
    db.from("payments").select("id, plan").eq("status", "pending").maybeSingle(),
    // Only decides whether the Admin link shows. The database checks again on every admin request.
    db.rpc("am_admin").then((r) => (r.error ? { data: false } : r)),
  ]).then((all) => all.map(check));
  const paid = profile.plan !== "free" && (!profile.plan_until || Date.parse(profile.plan_until) > Date.now());
  return { voices: voices.map(named), voiceovers, usage, plans, isAdmin, pending: open, planUntil: paid ? profile.plan_until : null, plan: plans.find((p) => p.id === (paid ? profile.plan : "free")), interest: interest.map((i) => i.plan) };
}

export async function addVoice({ name, title, who, method, consentText, consentVersion, print, wav }) {
  const v = await call("create_voice", { p_name: name, p_relationship: who, p_method: method, p_consent_text: consentText, p_consent_version: consentVersion, p_print: print, p_title: title || name });
  try {
    await upload(v.sample_path, wav, "audio/wav");
    return named(await call("finish_voice", { p_id: v.id }));
  } catch (e) {
    await db.rpc("delete_voice", { p_id: v.id });
    throw e;
  }
}
export const renameVoice = (id, title) => call("title_voice", { p_id: id, p_title: title });
async function speech(body) {
  const { data, error } = await db.functions.invoke("speak", { body });
  if (!error) return data;
  const said = await error.context?.json?.().catch(() => null);
  throw new Error(said?.error || "The speech service can't be reached. Check your connection and try again.");
}
export const speakPart = (id, index, engine) => speech({ action: "part", id, index, engine });

// The speech provider's copy goes first, so a deleted voice never lives on there.
export async function removeVoice(v) {
  await speech({ action: "forget", voice: v.id });
  check(await files.remove([v.sample_path]));
  await call("delete_voice", { p_id: v.id });
}

const samples = new Map();
export async function voiceSample(v) {
  if (!samples.has(v.id)) samples.set(v.id, check(await files.download(v.sample_path)));
  return samples.get(v.id);
}

export const startVoiceover = (voice, script, language) => call("start_voiceover", { p_voice: voice, p_script: script, p_language: language });
export const failVoiceover = (id) => call("fail_voiceover", { p_id: id });
export async function saveVoiceover(o, mp3, seconds) {
  await upload(o.audio_path, mp3, "audio/mpeg");
  return call("finish_voiceover", { p_id: o.id, p_seconds: seconds });
}
export async function removeVoiceover(o) {
  check(await files.remove([o.audio_path]));
  await call("delete_voiceover", { p_id: o.id });
}
export const voiceoverAudio = async (o) => check(await files.download(o.audio_path));

export const askForPlan = async (plan) => {
  const { data } = await db.auth.getSession();
  check(await db.from("plan_interest").insert({ user_id: data.session.user.id, plan }));
};

async function pay(body) {
  const { data, error } = await db.functions.invoke("pay", { body });
  if (!error) return data;
  const said = await error.context?.json?.().catch(() => null);
  throw new Error(said?.error || "The payment service can't be reached. Check your connection and try again.");
}
export const startPayment = (plan, phone) => pay({ action: "start", plan, phone });
export const checkPayment = (id) => pay({ action: "check", id });

export const admin = {
  overview: () => call("admin_overview"),
  people: (search, show, from) => call("admin_people", { p_search: search, p_show: show, p_from: from }),
  person: (id) => call("admin_person", { p_id: id }),
  payments: (show, from) => call("admin_payments", { p_show: show, p_from: from }),
  history: (from) => call("admin_history", { p_from: from }),
  setPlan: (id, plan, days) => call("admin_set_plan", { p_id: id, p_plan: plan, p_days: days }),
  pause: (id, paused) => call("admin_pause", { p_id: id, p_paused: paused }),
  savePlan: (plan, price, voices, month, script, day) => call("admin_save_plan", { p_plan: plan, p_price: price, p_voices: voices, p_month: month, p_script: script, p_day: day }),
};

export async function closeAccount() {
  await speech({ action: "forget", all: true });
  const { data } = await db.auth.getSession();
  for (const kind of ["voices", "voiceovers"]) {
    const dir = `${data.session.user.id}/${kind}`;
    for (;;) {
      const found = check(await files.list(dir, { limit: 100 }));
      if (!found.length) break;
      const gone = check(await files.remove(found.map((f) => `${dir}/${f.name}`)));
      if (!gone.length) throw new Error("Some files could not be removed. Try again.");
    }
  }
  const {localData}=await import("./media-local");
  for(const mode of ["video","book"]){
    const prefix=data.session.user.id+"/"+mode+"/";
    await localData(prefix,"erase").catch(()=>{});
    try{localStorage.removeItem("vv-read-"+prefix)}catch{}
  }
  await call("delete_account");
  await db.auth.signOut({ scope: "local" });
}

// Projects use the existing authenticated account and owner-only RLS. Revisions prevent stale overwrites.
export const loadProjects = async () => check(await db.from("production_projects").select("*").order("updated_at", { ascending: false }).limit(200));
export const createProject = async ({ title, kind, scenes }) => check(await db.from("production_projects").insert({ title, kind, scenes }).select().single());
export async function updateProject(project) {
  const result = check(await db.from("production_projects").update({
    title: project.title.trim(), kind: project.kind, scenes: project.scenes, revision: project.revision + 1,
  }).eq("id", project.id).eq("revision", project.revision).select().maybeSingle());
  if (!result) throw new Error("This project was changed on another device. Reload it before saving.");
  return result;
}
export const removeProject = async (id) => check(await db.from("production_projects").delete().eq("id", id));
export const loadProjectTakes = async (ids) => ids.length ? check(await db.from("voiceovers").select("*").in("id", [...new Set(ids)]).eq("status", "done")) : [];
export async function attachProjectTake({ projectId, sceneId, identity }, takeId) {
  const { sceneIdentity } = await import("./production.mjs");
  // A render may finish after a scene was edited elsewhere. Never attach stale audio to changed text.
  for (let attempt = 0; attempt < 2; attempt++) {
    const project = check(await db.from("production_projects").select("*").eq("id", projectId).maybeSingle());
    const scene = project?.scenes.find((s) => s.id === sceneId);
    if (!scene || sceneIdentity(scene) !== identity) return false;
    try {
      return await updateProject({ ...project, scenes: project.scenes.map(s => s.id === sceneId ? { ...s, take: { id: takeId, identity } } : s) });
    } catch (e) { if (attempt === 1) throw e; }
  }
}

export const casting = async (op="list",args={})=>call("voice_cast",{op,args});
export const deliveryKey = async (pid,op="status")=>call("delivery_key",{pid,op});

export const licensing = (op="list",args={})=>call("voice_license",{op,args});
export async function licenseCheckout(action,id,phone){
  const {data,error}=await db.functions.invoke("license-pay",{body:{action,id,phone}});
  if(!error)return data;
  const message=await error.context?.json?.().catch(()=>null);
  throw Error(message?.error || "Payment service unavailable. Refresh before trying again.");
}
export const business=(op="list",a={})=>call("voice_business",{op,a});
export const portal=(portal_id,submission=null)=>call("business_portal",{portal_id,submission});
export const deliveries=db.storage.from("business-delivery");
