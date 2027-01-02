import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";
import {
  providers,
  available,
  produce,
  validScenes,
  eligible,
} from "@/lib/free-studio.mjs";
export const maxDuration = 60;
const keys = {
  gemini: process.env.VETELLA_GEMINI_FREE_KEY,
  groq: process.env.VETELLA_GROQ_FREE_KEY,
  openrouter: process.env.VETELLA_OPENROUTER_FREE_KEY,
};
const checks = new Map();
function check(name) {
  const entry = checks.get(name);
  if (entry && entry.until > Date.now()) return entry.value;
  const value = available(name, keys[name]);
  checks.set(name, { until: Date.now() + 300000, value });
  return value;
}
const reply = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function allowed(req, n) {
  return n !== "gemini" || eligible(req.headers.get("x-vercel-ip-country"));
}
export async function GET(request) {
  const capabilities = {};
  await Promise.all(
    providers.map(async (name) => {
      const model = await check(name);
      capabilities[name] = model
        ? allowed(request, name)
          ? model
          : "region-limited"
        : null;
    }),
  );
  return reply(capabilities);
}
async function reserve(token, provider) {
  const auth = await fetch(
    SUPABASE_URL + "/rest/v1/rpc/reserve_studio_request",
    {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_provider: provider }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    },
  );
  if (!auth.ok) return 401;
  return (await auth.json()) === true ? 200 : 429;
}
export async function POST(request) {
  const token = request.headers.get("authorization") || "";
  if (!/^Bearer [A-Za-z0-9._-]{30,}$/.test(token))
    return reply({ error: "Sign in to use the shared models." }, 401);
  const provider = request.headers.get("x-studio-provider");
  const invalid = () => reply({ error: "Invalid studio request." }, 400);
  if (
    !providers.includes(provider) ||
    !allowed(request, provider) ||
    request.headers.get("x-studio-consent") !== "approved"
  )
    return invalid();
  const audio = provider === "groq";
  const type = request.headers.get("content-type")?.split(";")[0];
  if (type !== (audio ? "audio/wav" : "application/json")) return invalid();
  if (Number(request.headers.get("content-length")) > 3500000) return invalid();
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 3500000 || bytes.byteLength < 45) return invalid();
    let body;
    if (audio) {
      const v = new DataView(bytes);
      if (
        v.getUint32(0) !== 0x52494646 ||
        v.getUint32(8) !== 0x57415645 ||
        v.getUint16(20, true) !== 1 ||
        v.getUint16(22, true) !== 1 ||
        v.getUint32(24, true) !== 16000 ||
        v.getUint16(34, true) !== 16 ||
        v.getUint32(40, true) !== bytes.byteLength - 44
      )
        return invalid();
      body = new Blob([bytes], { type: "audio/wav" });
    } else {
      body = JSON.parse(new TextDecoder().decode(bytes));
      if (body?.provider !== provider || !validScenes(body)) return invalid();
    }
    const model = await check(provider);
    if (!model)
      return reply(
        { error: "This free model is unavailable. Choose local analysis." },
        503,
      );
    const access = await reserve(token, provider);
    if (access !== 200)
      return reply(
        {
          error:
            access === 401
              ? "Sign in again to continue."
              : "Request limit reached. Wait briefly or use on-device analysis.",
        },
        access,
      );
    const result = await produce(
      provider,
      keys[provider],
      model,
      body,
      AbortSignal.any([request.signal, AbortSignal.timeout(42000)]),
    );
    return reply({ ...result, model });
  } catch (error) {
    if (error.message === "quota")
      return reply(
        {
          error:
            "Free provider quota reached. Try later or use on-device analysis.",
        },
        429,
      );
    return reply(
      {
        error:
          "No usable result from the free model. Try a shorter clip or use on-device analysis.",
      },
      502,
    );
  }
}
