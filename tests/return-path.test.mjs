import test from "node:test";
import assert from "node:assert/strict";
import { studioDestination } from "../lib/return-path.mjs";
test("sign-in remembers narrator and recording choices but strips unrelated query data", () => {
  assert.equal(
    studioDestination("/studio/narrators", "?preview=F2&token=test"),
    "/studio/narrators?preview=F2",
  );
  assert.equal(
    studioDestination("/studio/voices", "?add=1"),
    "/studio/voices?add=1",
  );
  assert.equal(
    studioDestination("/studio/narrators", "?preview=../unknown"),
    "/studio/narrators",
  );
  for (const path of [
    "//example.com",
    "https://example.com",
    "/studio/../admin",
    "/studio",
  ])
    assert.equal(studioDestination(path, ""), "");
});
