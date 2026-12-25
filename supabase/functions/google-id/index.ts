// Tells the app which Google client ID this project signs in with, for One Tap. The ID is public: Google shows it in every sign-in link.
// It is read from the project's own sign-in redirect, so it always matches the Google settings in Supabase. The client secret is never involved.
const ORIGINS = ["https://voice.vetelladata.com", "http://localhost:3000"];
let id = "";

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const headers = { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], Vary: "Origin", "Cache-Control": "no-store" };
  if (req.method !== "GET") return Response.json({ error: "Not found" }, { status: 404, headers });
  try {
    if (!id) {
      const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/authorize?provider=google`, { redirect: "manual", signal: AbortSignal.timeout(8000) });
      const to = new URL(r.headers.get("location") || "");
      const found = to.searchParams.get("client_id") || "";
      if (to.hostname === "accounts.google.com" && /^[\w-]+\.apps\.googleusercontent\.com$/.test(found)) id = found;
    }
  } catch (e) { console.error("google-id", (e as Error).name); }
  return Response.json({ id: id || null }, { headers: { ...headers, ...(id ? { "Cache-Control": "public, max-age=86400" } : {}) } });
});
