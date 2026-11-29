import assert from "node:assert/strict";
import test from "node:test";

const origin = new URL(process.env.AERO_TEST_URL || "http://127.0.0.1:4173")
  .origin;
const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
  new URL(origin).hostname,
);
const get = (path) => fetch(new URL(path, origin));
const post = (path, body) =>
  fetch(new URL(path, origin), {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });

test("the app serves the household overview with browser protection headers", async () => {
  const response = await get("/");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Household overview/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /frame-ancestors 'none'/,
  );
});
test("both read endpoints reject an unsupported city", async () => {
  for (const resource of ["forecast", "missions"]) {
    assert.equal((await get("/api/" + resource + "?city=unknown")).status, 400);
  }
});
test("the copilot requests clarification for an invalid request and extracts a clear routine", async () => {
  assert.equal(
    (await post("/api/copilot", { task: "explain", lang: "English", text: "" }))
      .status,
    400,
  );
  const response = await post("/api/copilot", {
    task: "extract",
    lang: "English",
    text: "Park walk at 5 pm for 30 minutes",
  });
  assert.equal(response.status, 200);
  const { draft, provider } = await response.json();
  assert.equal(draft.start, 1020);
  assert.equal(draft.duration, 30);
  assert.ok(provider);
});
test("the missions endpoint returns today's aggregate", async () => {
  const response = await get("/api/missions?city=kolkata");
  assert.equal(response.status, 200);
  const { totals } = await response.json();
  assert.ok(
    totals &&
      Object.values(totals).every(
        (count) => Number.isInteger(count) && count >= 0,
      ),
  );
});
test(
  "invalid contributions are rejected before storage",
  { skip: !loopback },
  async () => {
    for (const body of [
      { city: "delhi", mission: "made-up", token: crypto.randomUUID() },
      { city: ["delhi"], mission: "idle", token: crypto.randomUUID() },
      { city: "kolkata", mission: "transit", token: "a".repeat(36) },
    ])
      assert.equal((await post("/api/missions", body)).status, 400);
  },
);
test(
  "concurrent retries increment only one city's daily total once",
  { skip: !loopback },
  async () => {
    const city = "kolkata",
      mission = "idle",
      token = crypto.randomUUID();
    async function count(city) {
      const response = await get("/api/missions?city=" + city);
      assert.equal(response.status, 200);
      return (await response.json()).totals[mission] ?? 0;
    }
    const before = await count(city),
      other = await count("mumbai");
    const responses = await Promise.all(
      [token, token.toUpperCase(), token].map((value) =>
        post("/api/missions", { city, mission, token: value }),
      ),
    );
    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.equal((await response.json()).recorded, true);
    }
    assert.equal(await count(city), before + 1);
    assert.equal(await count("mumbai"), other);
  },
);
