import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";
import { voiceRequest } from "@/lib/business.mjs";
async function handle(request) {
  return voiceRequest(request, async (body) => {
    const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/business_api", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw Error();
    return res.json();
  });
}
export { handle as GET, handle as POST };
