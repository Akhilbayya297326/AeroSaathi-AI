import assert from "node:assert/strict";
const origin = process.env.AERO_TEST_URL || "http://127.0.0.1:4173";
const url = (path) => new URL(path, origin);
const post = (path, body) =>
  fetch(url(path), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: new URL(origin).origin,
    },
    body: JSON.stringify(body),
  });
assert.match(await (await fetch(url("/"))).text(), /Household overview/);
assert.equal((await fetch(url("/api/forecast?city=unknown"))).status, 400);
assert.equal(
  (await post("/api/copilot", { task: "explain", lang: "English", text: "" }))
    .status,
  400,
);
const draft = await (
  await post("/api/copilot", {
    task: "extract",
    lang: "English",
    text: "Park walk at 5 pm for 30 minutes",
  })
).json();
assert.equal(draft.draft.start, 1020);
assert.equal(draft.draft.duration, 30);
assert.equal(
  (
    await post("/api/missions", {
      city: "delhi",
      mission: "made-up",
      token: crypto.randomUUID(),
    })
  ).status,
  400,
);
// Only write test completions to a loopback development database.
if (["localhost", "127.0.0.1"].includes(new URL(origin).hostname)) {
  const city = "kolkata",
    mission = "idle",
    token = crypto.randomUUID();
  const count = async () => {
    const r = await fetch(url("/api/missions?city=" + city));
    assert.equal(r.status, 200);
    return (await r.json()).totals[mission] ?? 0;
  };
  const before = await count();
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await post("/api/missions", { city, mission, token })).status,
      200,
    );
  assert.equal(await count(), before + 1);
}
console.log("API integration checks passed for " + origin);
