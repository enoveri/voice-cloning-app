import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { record, share, totals, VERSION } from "../lib/licensing.mjs";
import { studioDestination } from "../lib/return-path.mjs";

test("Creator balances exclude refunds, pending collections and disputed sales", () => {
  assert.equal(share(1001), 700);
  const row = { paid: "2026-01-01", ownerShare: 700 };
  assert.deepEqual(
    totals([
      { ...row, state: "expired" },
      { ...row, state: "active", paidOut: "2026-02-01" },
      { ...row, state: "review" },
      { ...row, state: "refunded" },
      { ...row, state: "paying", paid: null },
    ]),
    { paid: 700, due: 700, review: 700 },
  );
});
test("Licence export includes the grant, project, time limit and exclusions", () => {
  const text = record(
    {
      version: VERSION,
      alias: "Voice",
      language: "English",
      kind: "Exclusive",
      sector: "Retail",
      uses: 2,
      channels: "Uganda",
      price: 1500,
    },
    {
      id: "lic-45",
      client: "Customer",
      project: "City",
      scope: "Radio",
      state: "active",
      created: "2026-12-29",
      approved: "2026-12-30",
      source: "recorded",
      activated: "2026-12-31",
      expires: "2027-01-31",
      script: "Happy New Year!",
    },
  );
  for (const field of [
    "lic-45",
    "Customer",
    "City",
    "Radio",
    "2027-01-31",
    "UGX 1,500",
    VERSION,
    "Placement limit — 2",
    "Happy New Year!",
    "No voice extraction",
  ])
    assert.ok(text.includes(field));
  assert.equal(
    studioDestination("/studio/licensing", "?script=secret"),
    "/studio/licensing",
  );
});

// Run the same Edge handler in isolation with stubbed provider, auth and ledger adapters.
const code = stripTypeScriptTypes(
  readFileSync("supabase/functions/license-pay/index.ts", "utf8").replace(
    /^import .*$/m,
    "",
  ),
);
const id = "ec75a5cf-aaff-4186-9c32-3c3b488d8d30";
function fake(receipt = {}) {
  let handler, collect;
  const calls = [];
  const ledger = {
    auth: { getUser: async () => ({ data: { user: { id: "member" } } }) },
    rpc: async (name, args) => {
      assert.equal(name, "license_payment");
      calls.push(args);
      return {
        data: {
          id: "txn",
          status:
            args.action === "settle"
              ? "paid"
              : args.action === "fail"
                ? "failed"
                : "pending",
          amount: 12000,
        },
      };
    },
  };
  const network = async (url, args) => {
    if (url.endsWith("/token")) return Response.json({ access_token: "test" });
    if (url.endsWith("/collect")) {
      collect = JSON.parse(args.body);
      return Response.json({});
    }
    assert.ok(url.endsWith("/external-id/txn"));
    return Response.json({
      id: "provider-42",
      externalId: "txn",
      walletId: "IOTEC_WALLET_ID",
      currency: "UGX",
      amount: 12000,
      status: "Success",
      ...receipt,
    });
  };
  new Function("Deno", "createClient", "fetch", code)(
    {
      env: { get: (k) => k },
      serve: (f) => {
        handler = f;
      },
    },
    () => ledger,
    network,
  );
  return {
    calls,
    get charge() {
      return collect;
    },
    request: (action, login = true) =>
      handler(
        new Request("https://test.invalid", {
          method: "POST",
          headers: login ? { Authorization: "Bearer test" } : {},
          body: JSON.stringify({
            id,
            action,
            phone: "0770000000",
            amount: 1,
            actor: "fake",
            status: "paid",
          }),
        }),
      ),
  };
}
test("Only signed-in checkout may initiate collection and the ledger sets amount and actor", async () => {
  const x = fake();
  assert.equal((await x.request("start", false)).status, 401);
  assert.equal(x.calls.length, 0);
  const r = await x.request("start");
  assert.deepEqual(await r.json(), { status: "pending" });
  assert.equal(x.charge.amount, 12000);
  assert.equal(x.charge.externalId, "txn");
  assert.deepEqual(x.calls, [
    { actor: "member", action: "open", purchase_id: id },
  ]);
});
test("Receipt checks reject mismatched amount, merchant, currency and transaction", async () => {
  for (const field of [
    { amount: 100 },
    { walletId: "wrong" },
    { currency: "USD" },
    { externalId: "other" },
  ]) {
    const x = fake(field);
    assert.equal((await x.request("check")).status, 400);
    assert.deepEqual(
      x.calls.map((c) => c.action),
      ["lookup"],
    );
    assert.equal(x.charge, undefined);
  }
});
test("Receipt checks settle success, close rejection and leave unknown payments pending without recollection", async () => {
  for (const [status, action, expected] of [
    ["Success", "settle", "paid"],
    ["Rejected", "fail", "failed"],
    ["Processing", "lookup", "pending"],
  ]) {
    const x = fake({ status });
    assert.deepEqual(await (await x.request("check")).json(), {
      status: expected,
    });
    assert.equal(x.calls.at(-1).action, action);
    assert.equal(x.charge, undefined);
    if (action === "settle")
      assert.equal(x.calls.at(-1).receipt, "provider-42");
  }
});
