export const VERSION = "voice-license-v1";
export const kinds = [
  "Personal",
  "Advertising",
  "Audiobook",
  "Brand",
  "Exclusive",
];
export const sectors = [
  "Education",
  "Entertainment",
  "Technology",
  "Retail",
  "Travel",
  "Other",
];
export const money = (n) =>
  Number(n) === 0 ? "Free" : "UGX " + Number(n).toLocaleString("en-US");
export const share = (n) => Math.floor((n * 7) / 10);
export const date = (v) =>
  v
    ? new Date(v).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
export const rules =
  "One named project. Each placement is one distinct publication or ad, regardless of views. No voice extraction, model training, sublicensing, impersonation, political campaigning, sexual content, fraud or deceptive endorsements. Disclose AI speech. Stop use when the licence expires or is suspended.";
export const states = {
  requested: "Awaiting approval",
  ready: "Ready to pay",
  paying: "Payment pending",
  active: "Active",
  expired: "Expired",
  lapsed: "Checkout expired",
  withdrawn: "Withdrawn",
  declined: "Declined",
  revoked: "Revoked",
  review: "Access suspended",
  refunded: "Refunded",
};
export function totals(orders) {
  return orders.reduce(
    (r, x) => {
      if (!x.paid) return r;
      if (x.paidOut) r.paid += x.ownerShare;
      if (x.state === "review") r.review += x.ownerShare;
      else if (x.state !== "refunded" && !x.paidOut) r.due += x.ownerShare;
      return r;
    },
    { due: 0, paid: 0, review: 0 },
  );
}
export function record(o, g) {
  return [
    "Vetella Voice • Licence record",
    g.id,
    "Status at export — " + states[g.state],
    "Exported " + new Date().toISOString(),
    "Terms " + o.version + " • " + o.alias + " • " + o.language,
    "Licensee — " + g.client,
    "Project — " + g.project,
    "Category — " + o.kind + " / " + o.sector,
    "Placement limit — " + o.uses,
    "Channels and territory — " + o.channels,
    "Restrictions — " + (o.restrictions || "Standard terms"),
    "Scope — " + g.scope,
    "Price — " + money(o.price),
    "Client accepted " + g.created,
    "Approved " + g.approved,
    "Audio — " + g.source,
    "Active from " + g.activated + " until " + g.expires,
    "",
    rules,
    o.kind === "Exclusive"
      ? "Exclusive across active Vetella Voice licences for this saved voice during the term."
      : "Non-exclusive.",
    "Check current status in Vetella Voice before use. This record cannot renew a licence.",
    "https://voice.vetelladata.com/terms",
    "",
    "Approved script",
    g.script,
  ].join("\n");
}
