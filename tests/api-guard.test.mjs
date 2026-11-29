import assert from "node:assert/strict";
import test from "node:test";
import { createRateLimiter, input } from "../lib/api-guard.ts";
import { contributionKey, parseContribution } from "../lib/contribution.ts";

function jsonRequest(body, type = "application/json") {
  return new Request("https://example.test/api", {
    method: "POST",
    headers: { "content-type": type },
    body,
    duplex: "half",
  });
}
test("JSON media type accepts case and charset but rejects an unrelated media type", async () => {
  assert.deepEqual(
    await input(jsonRequest("{}", "Application/JSON; charset=utf-8")),
    {},
  );
  await assert.rejects(input(jsonRequest("{}", "application/json-seq")));
});
test("streaming body respects the byte limit and accepts split UTF-8 characters", async () => {
  const text = JSON.stringify({ city: "दिल्ली" });
  const bytes = new TextEncoder().encode(text);
  const chunks = () =>
    new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    });
  assert.deepEqual(
    await input(jsonRequest(chunks()), bytes.length),
    JSON.parse(text),
  );
  await assert.rejects(input(jsonRequest(chunks()), bytes.length - 1));
});
test("malformed UTF-8 cannot silently change a JSON string", async () => {
  await assert.rejects(input(jsonRequest(Uint8Array.of(34, 255, 34))));
});
test("a full rate-limit window resets at 60 seconds and expired keys free capacity", () => {
  let now = 0;
  const limited = createRateLimiter(() => now, 2);
  assert.equal(limited("copilot:one", 2), false);
  assert.equal(limited("copilot:one", 2), false);
  assert.equal(limited("copilot:one", 2), true);
  assert.equal(limited("mission:one", 1), false);
  assert.equal(limited("mission:two", 1), true);
  now = 59_999;
  assert.equal(limited("copilot:one", 2), true);
  now++;
  assert.equal(limited("mission:two", 1), false);
  assert.equal(limited("copilot:one", 2), false);
});
test("renewing a limiter key keeps another tenant's active limit intact", () => {
  let now = 0;
  const limited = createRateLimiter(() => now, 2);
  assert.equal(limited("first", 1), false);
  now = 1000;
  assert.equal(limited("second", 1), false);
  now = 60000;
  assert.equal(limited("first", 1), false);
  assert.equal(limited("new", 1), true);
  now = 61000;
  assert.equal(limited("new", 1), false);
  assert.equal(limited("first", 1), true);
});
const valid = {
  city: "delhi",
  mission: "idle",
  token: "eef16048-aef7-40c1-8aec-54fad2f4ea43",
};
for (const [label, fields] of [
  ["city sent as an array", { city: ["delhi"] }],
  ["unsupported mission", { mission: "unknown" }],
  ["wrong token layout", { token: "e".repeat(36) }],
  ["missing token", { token: undefined }],
])
  test("contribution rejects " + label, () => {
    assert.equal(parseContribution({ ...valid, ...fields }), null);
  });
test("duplicate browser tokens are case-insensitive and hashes are scoped to city, mission and day", () => {
  const day = "2026-11-29";
  const key = contributionKey(parseContribution(valid), day);
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.equal(
    contributionKey(
      parseContribution({ ...valid, token: valid.token.toUpperCase() }),
      day,
    ),
    key,
  );
  for (const variant of [{ city: "mumbai" }, { mission: "transit" }]) {
    assert.notEqual(
      contributionKey(parseContribution({ ...valid, ...variant }), day),
      key,
    );
  }
  assert.notEqual(contributionKey(valid, "2026-11-30"), key);
});
