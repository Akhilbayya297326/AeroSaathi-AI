import test from "node:test";
import assert from "node:assert/strict";
import { indoorAdvice, initialIndoor, whoFuel } from "../lib/indoor.ts";
import { describe } from "../lib/format.ts";
import { freshHome } from "../lib/model.ts";

const quietRoom = {
  ...initialIndoor,
  fuel: "No indoor cooking",
  windows: false,
  incense: false,
  sweeping: false,
};
test("a room without reported sources gets a free follow-up action", () => {
  const actions = indoorAdvice(quietRoom, 65);
  assert.deepEqual(
    actions.map((action) => [action.title, action.cost]),
    [["Keep checking indoor sources", "₹0"]],
  );
});
test("solid-fuel cooking keeps the source and uncertain price visible", () => {
  const actions = indoorAdvice(
    { ...quietRoom, fuel: "Wood or charcoal", exhaust: true },
    140,
  );
  assert.equal(actions[0].source, whoFuel);
  assert.equal(actions[0].cost, "Cost varies");
  assert.ok(actions.some((action) => action.title.includes("vented hood")));
});
test("ventilation advice changes across the AQI boundary and filter costs respect the household budget", () => {
  const room = { ...quietRoom, windows: true, budget: 499 };
  assert.deepEqual(
    indoorAdvice(room, 100).map((action) => action.title),
    ["Check outdoor air before airing rooms"],
  );
  assert.deepEqual(
    indoorAdvice({ ...room, budget: 500 }, 101).map((action) => action.title),
    ["Choose ventilation times carefully", "Compare filter replacement costs"],
  );
});
test("receipt descriptions distinguish deferred, indoor, shared and outdoor travel", () => {
  const a = freshHome().activities[2];
  assert.equal(describe({ ...a, deferred: true }), "Deferred for today");
  assert.match(describe({ ...a, outside: 0, mode: "none" }), /indoors$/);
  assert.match(describe({ ...a, combined: true }), /shared trip · Petrol car$/);
  assert.match(describe(a), /25 min outside · Petrol car$/);
});
