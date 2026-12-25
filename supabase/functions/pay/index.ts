// Mobile money through ioTec Pay. Callers are checked here against their Supabase sign-in.
// Needs three secrets: IOTEC_CLIENT_ID, IOTEC_CLIENT_SECRET, IOTEC_WALLET_ID.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// Pasted keys often carry a stray space, line break or quote marks.
const env = (k: string) => (Deno.env.get(k) || "").trim().replace(/^(["'])(.*)\1$/s, "$2").trim();
const API = "https://pay.iotec.io/api/collections/";
const ORIGINS = ["https://voice.vetelladata.com", "http://localhost:3000"];

class Told extends Error {}
const configured = () => !!(env("IOTEC_CLIENT_ID") && env("IOTEC_CLIENT_SECRET") && env("IOTEC_WALLET_ID"));

async function headers() {
  if (!configured()) throw new Told("Mobile money isn't available yet.");
  const r = await fetch("https://id.iotec.io/connect/token", {
    method: "POST", signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: env("IOTEC_CLIENT_ID"), client_secret: env("IOTEC_CLIENT_SECRET") }),
  });
  const said = await r.json().catch(() => null);
  const token = r.ok && said?.access_token;
  // Only the status and ioTec's short error code are logged, never the keys.
  if (!token) console.error("ioTec sign-in refused", r.status, String(said?.error || "no code").slice(0, 60));
  if (!token) throw new Told("The payment service isn't responding. Try again in a few minutes.");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}
async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  if (error?.code === "P0001") throw new Told(error.message);
  if (error) throw error;
  return data;
}

async function start(user: string, plan: unknown, phone: unknown) {
  const payer = String(phone ?? "").replace(/[\s()-]/g, "").replace(/^(0|\+256)/, "256");
  if (!/^2567\d{8}$/.test(payer)) throw new Told("Enter an MTN or Airtel number, like 0772 123 456.");
  const auth = await headers();
  const pay = await rpc("open_payment", { p_user: user, p_plan: String(plan), p_phone_end: payer.slice(-3) });
  const sent = await fetch(API + "collect", {
    method: "POST", headers: auth, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ category: "MobileMoney", currency: "UGX", walletId: env("IOTEC_WALLET_ID"), externalId: pay.id, payer, amount: pay.amount_ugx, payerNote: "Vetella Voice plan", payeeNote: `Vetella Voice ${pay.plan}` }),
  }).catch(() => null);
  if (!sent?.ok) {
    // Long numbers and ids are masked, so phone numbers and wallet details stay out of the logs.
    const why = (await sent?.text().catch(() => "") || "").replace(/[0-9a-f-]{20,}|\d{5,}/gi, "#").slice(0, 400);
    console.error("ioTec collect", sent ? sent.status : "no answer", "wallet id format ok:", /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(env("IOTEC_WALLET_ID")), why);
  }
  // A clear refusal ends the payment. Anything unclear stays pending until ioTec confirms it either way.
  if (sent && [400, 401, 403, 422].includes(sent.status)) {
    await rpc("fail_payment", { p_id: pay.id, p_reason: "The request was not accepted" });
    throw new Told("We couldn't start this payment, and nothing was charged. Check the number or try again later.");
  }
  return { id: pay.id, status: "pending" };
}

async function check(user: string, id: unknown) {
  const { data: pay } = await db.from("payments").select("*").eq("id", String(id)).eq("user_id", user).maybeSingle();
  if (!pay) throw new Told("That payment couldn't be found.");
  if (pay.status !== "pending") return { id: pay.id, status: pay.status, reason: pay.reason };
  const r = await fetch(API + "external-id/" + pay.id, { headers: await headers(), signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (r?.status === 404 && Date.now() - Date.parse(pay.created_at) > 600000) {
    await rpc("fail_payment", { p_id: pay.id, p_reason: "The request never reached the network" });
    return { id: pay.id, status: "failed", reason: "The request never reached the network" };
  }
  const t = r?.ok ? await r.json() : null;
  if (!t?.id) return { id: pay.id, status: "pending" };
  const wallet = t.walletId ?? t.wallet?.id;
  if (t.externalId !== pay.id || wallet !== env("IOTEC_WALLET_ID") || t.currency !== "UGX" || Number(t.amount) !== pay.amount_ugx) {
    console.error("Payment details do not match", pay.id);
    throw new Told("We couldn't confirm this payment. Contact Vetella before paying again.");
  }
  if (t.status === "Success") {
    await rpc("settle_payment", { p_id: pay.id, p_provider_id: String(t.id), p_amount: Number(t.amount) });
    return { id: pay.id, status: "paid" };
  }
  if (["Failed", "Cancelled", "Rejected"].includes(t.status)) {
    const reason = String(t.statusMessage || t.status).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 160);
    await rpc("fail_payment", { p_id: pay.id, p_reason: reason });
    return { id: pay.id, status: "failed", reason };
  }
  return { id: pay.id, status: "pending" };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const cors = { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Not found" }, 404);
  try {
    const { data } = await db.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer /, ""));
    if (!data?.user) return reply({ error: "Please sign in again." }, 401);
    const body = await req.json().catch(() => ({}));
    if (body.action === "start") return reply(await start(data.user.id, body.plan, body.phone));
    if (body.action === "check") return reply(await check(data.user.id, body.id));
    return reply({ error: "Not found" }, 404);
  } catch (e) {
    if (e instanceof Told) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "The payment service had a problem. If you approved a payment, check it again before paying twice." }, 500);
  }
});
