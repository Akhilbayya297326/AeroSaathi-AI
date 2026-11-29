import assert from "node:assert/strict";
import test from "node:test";
import {
  affected,
  conflicts,
  isActivity,
  measure,
  propose,
} from "../lib/engine.ts";
import { freshHome, sampleForecast } from "../lib/model.ts";

const home = freshHome("2026-11-29");
const forecast = sampleForecast("delhi", home.day);
const walk = { ...home.activities[4], start: 630, duration: 60, outside: 60 };
test("opposing hourly changes still flag the affected activity at unchanged total exposure", () => {
  const updated = structuredClone(forecast);
  updated.hours[10].pm25 += 5;
  updated.hours[11].pm25 -= 5;
  assert.equal(
    measure(walk, forecast).exposure,
    measure(walk, updated).exposure,
  );
  assert.deepEqual([...affected([walk], updated, forecast).direct], [walk.id]);
});
test("a dependency chain is traced in reverse input order and omits deferred commitments", () => {
  const first = { ...walk, id: "first" };
  const next = { ...walk, id: "next", start: 700, after: "first", outside: 0 };
  const last = { ...next, id: "last", start: 800, after: "next" };
  const deferred = { ...last, id: "deferred", after: "last", deferred: true };
  const updated = structuredClone(forecast);
  updated.hours[10].pm25 += 1;
  assert.deepEqual(
    [...affected([deferred, last, next, first], updated, forecast).all].sort(),
    ["first", "last", "next"],
  );
});
test("editing or restoring malformed activity fields returns feedback without throwing", () => {
  for (const value of [
    null,
    { ...walk, optional: "false" },
    { ...walk, place: null },
    { ...walk, start: 1410, duration: 60 },
  ]) {
    assert.equal(isActivity(value), false);
    assert.equal(typeof conflicts([value], home.members), "string");
  }
});
test("adjacent commitments for one member can meet exactly at the hour", () => {
  const next = {
    ...walk,
    id: "next",
    start: walk.start + walk.duration,
    after: walk.id,
  };
  assert.equal(conflicts([walk, next], home.members), null);
  assert.equal(
    typeof conflicts([walk, { ...next, start: next.start - 1 }], home.members),
    "string",
  );
});
test("a fixed, over-budget routine is preserved and the plan explains the constraint", () => {
  const fixed = [{ ...home.activities[2], fixed: true, after: "" }];
  const plan = propose(
    fixed,
    home.members,
    forecast,
    0,
    "Lowest cost",
    new Set([fixed[0].id]),
  );
  assert.deepEqual(plan.activities, fixed);
  assert.deepEqual(plan.chosen, plan.before);
  assert.ok(plan.notes.some((note) => note.includes("exceed the budget")));
});
