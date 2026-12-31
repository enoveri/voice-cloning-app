const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export async function voiceRequest(request, call) {
  const token = /^Bearer (vb_[a-f0-9]{64})$/.exec(
    request.headers.get("authorization") || "",
  )?.[1];
  const send = (data, status) => Response.json(data, { status, headers });
  if (!token) return send({ error: "A valid business key is required" }, 401);
  const id = new URL(request.url).searchParams.get("id");
  const act =
    request.method === "POST" ? "submit" : id !== null ? "job" : "fetch";
  let payload = {};
  if (act === "submit") {
    if (Number(request.headers.get("Content-Length")) > 4096)
      return send({ error: "Body too large" }, 413);
    const data = await request.json().catch(() => null);
    if (
      typeof data?.script !== "string" ||
      data.script.trim().length < 2 ||
      data.script.length > 350
    )
      return send({ error: "Use 2–350 characters" }, 400);
    payload = { script: data.script.trim() };
  } else if (act === "job") payload = { id };
  try {
    const r = await call({ token, act, payload });
    if (!r) return send({ error: "Unknown or expired key" }, 401);
    if (r.error)
      return send(
        r,
        { scope: 403, limit: 429, full: 429, missing: 404 }[r.error] || 400,
      );
    if (r.audio)
      return new Response(
        Uint8Array.from(atob(r.audio), (c) => c.charCodeAt(0)),
        { headers: { ...headers, "Content-Type": "audio/mpeg" } },
      );
    return send(r, 202);
  } catch {
    return send({ error: "Temporarily unavailable" }, 503);
  }
}
export function lines(input) {
  const list = input
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!list.length || list.length > 200)
    throw Error("Add between 1 and 200 lines.");
  const index = list.findIndex(
    (s) => s.length > 350 || !/[\p{L}\p{N}]/u.test(s),
  );
  if (index >= 0)
    throw Error(
      "Check line " +
        (index + 1) +
        ". Use up to 350 characters with at least one word or number.",
    );
  return list;
}
export const usd = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
export const states = {
  consent: "Speaker review",
  requested: "Awaiting quote",
  quoted: "Quote ready",
  ordered: "Invoice due",
  paid: "In production",
  delivered: "Delivered",
  closed: "Closed",
  suspended: "Suspended",
};
export const expired = (d) =>
  d.state === "quoted" && Date.parse(d.quoted) + 14 * 86400000 <= Date.now();
export const dataRules =
  "One named project, 90 days from release. Evaluation permits testing only. ASR training permits speech recognition training only when explicitly approved. No voice synthesis, speaker identification, redistribution or use beyond scope. Stop processing on suspension or expiry. Delete source copies at the end of access.";
export function documentText(d, c, type) {
  return [
    "Vetella Voice · " + type,
    d.id,
    "Vetella AI Data Services · Kampala, Uganda",
    d.company + " / " + d.title,
    d.service + " · " + d.purpose,
    d.scope,
    c &&
      [
        c.title,
        c.language,
        c.minutes + " minutes",
        c.details,
        dataRules,
        "Speaker authorised " + d.authorised,
      ].join("\n"),
    "Quoted " + d.quoted,
    d.terms,
    "Total " + usd(d.usd) + " USD",
    d.accepted &&
      "Accepted by " + d.signer + " on " + d.accepted + " · PO " + d.po,
    d.paid
      ? "Paid " + d.paid + " · " + (d.receipt || "Verified externally")
      : "Payment by arrangement with Vetella",
    d.delivered && "Released " + d.delivered,
    "Current status at export · " +
      (expired(d) ? "Quote expired" : states[d.state]),
    d.terms_version + " · https://voice.vetelladata.com/terms#business",
  ]
    .filter(Boolean)
    .join("\n\n");
}
