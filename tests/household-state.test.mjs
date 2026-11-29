import assert from "node:assert/strict";
import test from "node:test";
import { advanceDay, restoreHome } from "../lib/household-state.ts";
import { conflicts, totals } from "../lib/engine.ts";
import { freshHome, sampleForecast } from "../lib/model.ts";

const day = "2026-11-29";
test("one damaged receipt leaves valid historical receipts and household preferences intact", () => {
  const home = freshHome(day);
  const f = sampleForecast("mumbai", day);
  const metrics = totals(home.activities, f);
  const activity = home.activities[0];
  const receipt = {
    ...f,
    at: f.fetched,
    id: "receipt-1",
    plan: "Balanced",
    done: true,
    before: metrics,
    chosen: metrics,
    changes: ["School drop-off"],
    evidence: [{ before: activity, after: activity }],
  };
  const saved = {
    ...home,
    lang: "తెలుగు",
    city: "mumbai",
    budget: 0,
    receipts: [null, receipt, { ...receipt, before: {} }],
  };
  assert.deepEqual(restoreHome(saved, day), { ...saved, receipts: [receipt] });
});
test("bad activity or duplicate member IDs recover a coherent sample graph", () => {
  const home = freshHome(day);
  for (const fields of [
    { activities: [null] },
    { members: [home.members[0], home.members[0]] },
  ]) {
    const result = restoreHome(
      { ...home, ...fields, city: "kolkata", lang: null, budget: -1 },
      day,
    );
    assert.deepEqual(result.activities, home.activities);
    assert.deepEqual(result.members, home.members);
    assert.equal(result.city, "kolkata");
    assert.equal(result.lang, "English");
    assert.equal(result.budget, home.budget);
  }
});
test("a new IST day reactivates free optional slots and keeps occupied slots deferred", () => {
  const home = freshHome(day);
  const walk = home.activities.find((a) => a.id === "walk");
  walk.deferred = true;
  assert.equal(advanceDay(home, day), home);
  const tomorrow = "2026-11-30";
  assert.equal(
    advanceDay(home, tomorrow).activities.find((a) => a.id === "walk").deferred,
    false,
  );
  home.activities.push({
    ...walk,
    id: "appointment",
    title: "Appointment",
    deferred: false,
    optional: false,
  });
  const result = advanceDay(home, tomorrow);
  assert.equal(result.activities.find((a) => a.id === "walk").deferred, true);
  assert.equal(conflicts(result.activities, result.members), null);
  assert.equal(home.day, day);
});
