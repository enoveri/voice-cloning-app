// Mobile money through ioTec Pay. Callers are checked here against their Supabase sign-in.
// Needs three secrets: IOTEC_CLIENT_ID, IOTEC_CLIENT_SECRET, IOTEC_WALLET_ID.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
// Pasted keys often carry a stray space, line break or quote marks.
const env = (k: string) =>
  (Deno.env.get(k) || "")
    .trim()
    .replace(/^(["'])(.*)\1$/s, "$2")
    .trim();
const API = "https://pay.iotec.io/api/collections/";
const ORIGINS = ["https://voice.vetelladata.com", "http://localhost:3000"];

class Told extends Error {}
const configured = () =>
  !!(
    env("IOTEC_CLIENT_ID") &&
    env("IOTEC_CLIENT_SECRET") &&
    env("IOTEC_WALLET_ID")
  );

async function headers() {
  if (!configured()) throw new Told("Mobile money isn't available yet.");
  const r = await fetch("https://id.iotec.io/connect/token", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env("IOTEC_CLIENT_ID"),
      client_secret: env("IOTEC_CLIENT_SECRET"),
    }),
  });
  const said = await r.json().catch(() => null);
  const token = r.ok && said?.access_token;
  // Only the status and ioTec's short error code are logged, never the keys.
  if (!token)
    console.error(
      "ioTec sign-in refused",
      r.status,
      String(said?.error || "no code").slice(0, 60),
    );
  if (!token)
    throw new Told(
      "The payment service isn't responding. Try again in a few minutes.",
    );
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}
async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  if (error?.code === "P0001") throw new Told(error.message);
  if (error) throw error;
  return data;
}

// Never take a price, wallet, payment status or beneficiary from the browser.
async function checkout(
  user: string,
  id: string,
  action: string,
  phone: unknown,
) {
  const payer = String(phone || "")
    .replace(/[\s()-]/g, "")
    .replace(/^(0|\+256)/, "256");
  if (action === "start" && !/^2567\d{8}$/.test(payer))
    throw new Told("Enter an MTN or Airtel number in Uganda.");
  const auth = await headers();
  const change = (event: string, extra = {}) =>
    rpc("license_payment", {
      actor: user,
      purchase_id: id,
      action: event,
      ...extra,
    });
  const pay = await change(action === "start" ? "open" : "lookup");
  if (pay.status !== "pending") return { status: pay.status };
  const finish = (event: string, extra = {}) =>
    change(event, { transaction_id: pay.id, ...extra });
  if (action === "start") {
    const sent = await fetch(API + "collect", {
      method: "POST",
      headers: auth,
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        category: "MobileMoney",
        currency: "UGX",
        walletId: env("IOTEC_WALLET_ID"),
        externalId: pay.id,
        payer,
        amount: pay.amount,
        payerNote: "Vetella voice licence",
        payeeNote: "Voice licence " + pay.id,
      }),
    }).catch(() => null);
    if (sent && [400, 401, 403, 422].includes(sent.status))
      return await finish("fail");
    return { status: "pending" };
  }
  const r = await fetch(API + "external-id/" + pay.id, {
    headers: auth,
    signal: AbortSignal.timeout(10000),
  });
  const t = r.ok ? await r.json() : null;
  if (!t?.id) return { status: "pending" };
  if (
    t.externalId !== pay.id ||
    (t.walletId ?? t.wallet?.id) !== env("IOTEC_WALLET_ID") ||
    t.currency !== "UGX" ||
    Number(t.amount) !== pay.amount
  )
    throw new Told(
      "Payment details did not match. Contact Vetella before paying again.",
    );
  if (t.status === "Success")
    return await finish("settle", {
      receipt: String(t.id),
      amount_ugx: Number(t.amount),
    });
  if (["Failed", "Cancelled", "Rejected"].includes(t.status))
    return await finish("fail");
  return { status: "pending" };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin)
      ? origin
      : ORIGINS[0],
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: cors });
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "status") return reply({ configured: configured() });
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply({ error: "Sign in first." }, 401);
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return reply({ error: "Sign in again." }, 401);
    if (
      !["start", "check"].includes(body.action) ||
      typeof body.id !== "string" ||
      !/^[\da-f-]{36}$/i.test(body.id)
    )
      return reply({ error: "Invalid request." }, 400);
    const result = await checkout(
      data.user.id,
      body.id,
      body.action,
      body.phone,
    );
    return reply({ status: result.status });
  } catch (e) {
    if (e instanceof Told) return reply({ error: e.message }, 400);
    return reply(
      {
        error:
          "Could not confirm the payment. Refresh your orders before trying again.",
      },
      503,
    );
  }
});
