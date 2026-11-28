import test from "node:test";
import assert from "node:assert/strict";
import {
  affected,
  conflicts,
  measure,
  options,
  propose,
  strategies,
  totals,
} from "../lib/engine.ts";
import {
  category,
  freshHome,
  indiaDay,
  sampleForecast,
  smogScenario,
  validForecast,
} from "../lib/model.ts";
import { decodeForecast, getForecast } from "../lib/forecast.ts";
import { parseRoutine, validDraft, copy, localTopic } from "../lib/copilot.ts";
import { indoorAdvice, initialIndoor } from "../lib/indoor.ts";
import { input, limited } from "../lib/api-guard.ts";
const home = freshHome("2026-11-28"),
  list = home.activities,
  f = sampleForecast("delhi", home.day);
test("India day rolls over at 18:30 UTC", () => {
  assert.equal(indiaDay(new Date("2026-11-28T18:30:00Z")), "2026-11-29");
});
test("US AQI category boundaries", () => {
  assert.deepEqual([50, 51, 101, 151, 201, 301].map(category), [
    "Good",
    "Moderate",
    "Unhealthy for sensitive groups",
    "Unhealthy",
    "Very unhealthy",
    "Hazardous",
  ]);
});
test("hour-spanning activity uses weighted outdoor minutes", () => {
  const a = { ...list[1], start: 570, duration: 60, outside: 20 };
  assert.equal(
    measure(a, f).exposure,
    10 * f.hours[9].pm25 + 10 * f.hours[10].pm25,
  );
});
test("per-passenger factors multiply distance once", () => {
  const a = { ...list[2], distance: 10 };
  assert.equal(measure(a, f).carbon, 1.62);
  assert.equal(measure({ ...a, mode: "metro" }, f).carbon, 0.24);
});
test("indoor or deferred minutes are excluded from outdoor proxy", () => {
  assert.equal(measure({ ...list[0], outside: 0 }, f).exposure, 0);
  assert.equal(measure({ ...list[2], deferred: true }, f).carbon, 0);
});
test("reject missing person, overlap, dependency cycles and day overflow", () => {
  for (const patch of [
    { person: "missing" },
    { start: 540, person: "ananya" },
    { after: "play" },
    { start: 1439 },
    { duration: 0 },
    { distance: -1 },
  ])
    assert.ok(
      conflicts([{ ...list[0], ...patch }, ...list.slice(1)], home.members),
    );
  assert.equal(conflicts(list, home.members), null);
});
test("cascade scopes only directly affected and linked commitments", () => {
  const dependent = {
    ...list[3],
    id: "later",
    after: "groceries",
    person: "ananya",
    start: 1160,
  };
  const { direct, all } = affected([...list, dependent], smogScenario(f), f);
  assert.deepEqual([...direct].sort(), ["groceries", "walk"]);
  assert.ok(all.has("later"));
  assert.ok(!all.has("office"));
});
for (const strategy of strategies)
  test(strategy + " preserves fixed schedules and graph feasibility", () => {
    const plan = propose(list, home.members, smogScenario(f), 180, strategy);
    assert.equal(conflicts(plan.activities, home.members), null);
    assert.deepEqual(
      plan.activities.filter((x) => x.fixed),
      list.filter((x) => x.fixed),
    );
    assert.ok(plan.changes.length);
    assert.ok(plan.chosen.cost <= 180);
    assert.deepEqual(plan.chosen, totals(plan.activities, smogScenario(f)));
  });
test("mobility and required work constrain alternatives", () => {
  const a = { ...list[2], optional: false, indoorOption: false };
  const choices = options(a, list, { ...home.members[0], transit: false }).map(
    (o) => o.kind,
  );
  assert.ok(!choices.includes("Take metro"));
  assert.ok(!choices.includes("Defer outing"));
  assert.ok(!choices.includes("Move indoors"));
});
test("combine requires a compatible linked trip and counts travel only once", () => {
  const first = { ...list[2], start: 600 },
    next = { ...first, id: "second", after: first.id, start: 650 };
  const opt = options(next, [first, next], home.members[0]).find(
    (o) => o.kind === "Combine trips",
  );
  assert.ok(opt);
  assert.equal(measure(opt.activity, f).km, 0);
  assert.ok(
    !options(
      { ...next, place: "Elsewhere" },
      [first, next],
      home.members[0],
    ).some((o) => o.kind === "Combine trips"),
  );
});
test("receipt forecast snapshot reproduces the before and after delta", () => {
  const plan = propose(list, home.members, f, 180, "Balanced");
  const delta = plan.changes.reduce(
    (s, c) => s + measure(c.before, f).exposure - measure(c.after, f).exposure,
    0,
  );
  assert.ok(
    Math.abs(delta - (plan.before.exposure - plan.chosen.exposure)) < 1e-6,
  );
});
test("forecast parser rejects missing values and other local dates", () => {
  const series = {
    time: Array.from(
      { length: 24 },
      (_, i) => f.day + "T" + String(i).padStart(2, "0") + ":00",
    ),
    pm2_5: Array(24).fill(28),
    pm10: Array(24).fill(80),
    us_aqi: Array(24).fill(93),
  };
  assert.ok(
    validForecast(
      decodeForecast({ hourly: series }, "delhi", new Date(f.fetched)),
    ),
  );
  series.pm2_5[5] = null;
  assert.throws(() =>
    decodeForecast({ hourly: series }, "delhi", new Date(f.fetched)),
  );
  assert.throws(() =>
    decodeForecast(
      { hourly: series },
      "delhi",
      new Date("2026-11-29T10:00:00Z"),
    ),
  );
});
test("failed forecast fetch rejects instead of labeling sample data live", async () => {
  await assert.rejects(
    getForecast(
      "mumbai",
      async () => new Response(null, { status: 503 }),
      new Date(f.fetched),
    ),
  );
});
test("routine fallback asks for missing or ambiguous times; validates AI output", () => {
  assert.equal(parseRoutine("walk after lunch"), null);
  assert.equal(parseRoutine("walk at 14 pm for 30 minutes"), null);
  assert.equal(parseRoutine("Walk at 5 pm for 30 minutes").start, 1020);
  assert.equal(
    validDraft({
      title: "x",
      start: 1440,
      duration: 1,
      outside: 0,
      fixed: true,
    }),
    false,
  );
  assert.equal(
    validDraft({
      title: "x",
      start: 1,
      duration: 1,
      outside: 30,
      fixed: false,
    }),
    false,
  );
});
test("indoor priorities are budget-aware and source-linked", () => {
  const advice = indoorAdvice({ ...initialIndoor, smoke: true }, 168);
  assert.equal(advice[0].title, "Keep tobacco smoke outdoors");
  assert.ok(advice.every((a) => a.source.startsWith("https://")));
  assert.ok(!advice.some((a) => a.cost === "Check price"));
  assert.ok(
    indoorAdvice({ ...initialIndoor, budget: 600 }, 168).some(
      (a) => a.cost === "Check price",
    ),
  );
});
test("all explanation topics have English, Hindi and Telugu fallbacks", () => {
  for (const lang of Object.keys(copy))
    for (const topic of ["plan", "impact", "forecast", "indoor", "constraints"])
      assert.ok(copy[lang][topic].length > 30);
  assert.equal(localTopic("How is exposure estimated?"), "impact");
});
test("write boundary validates origin, byte limit and content type", async () => {
  const req = (s, h = {}) =>
    new Request("https://example.test/api", {
      method: "POST",
      body: s,
      headers: { "content-type": "application/json", ...h },
    });
  assert.deepEqual(await input(req('{"city":"delhi"}')), { city: "delhi" });
  await assert.rejects(input(req("{}", { origin: "https://different.test" })));
  await assert.rejects(input(req('"large"'), 2));
  await assert.rejects(input(req("{}", { "content-type": "text/plain" })));
});
test("browser writes survive an internal Next.js URL rewrite", async () => {
  const request = new Request("http://localhost:4173/api/copilot", {
    method: "POST",
    body: "{}",
    headers: {
      "content-type": "application/json",
      host: "127.0.0.1:4173",
      origin: "http://127.0.0.1:4173",
    },
  });
  assert.deepEqual(await input(request), {});
});
test("rate limiter caps bursts", () => {
  const r = new Request("https://example.test/");
  assert.equal(limited(r, "test", 1), false);
  assert.equal(limited(r, "test", 1), true);
});
