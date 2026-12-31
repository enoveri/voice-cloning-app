import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";
const reply = (payload, status) =>
  Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
export async function GET(request) {
  const token = /^Bearer (vv_[a-f0-9]{64})$/.exec(
    request.headers.get("authorization") || "",
  )?.[1];
  const deny = () =>
    reply({ error: "A valid project delivery key is required." }, 401);
  if (!token) return deny();
  try {
    const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/read_voice_delivery", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!data) return deny();
    if (data.limited)
      return reply({ error: "Daily delivery limit reached." }, 429);
    return reply(data, 200);
  } catch {
    return reply({ error: "Delivery service unavailable." }, 503);
  }
}
