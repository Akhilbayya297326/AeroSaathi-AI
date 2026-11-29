import assert from "node:assert/strict";
import test from "node:test";
import { decodeForecast, getForecast } from "../lib/forecast.ts";
import { indiaDay, isLiveForecastFor, sampleForecast } from "../lib/model.ts";

const noon = new Date("2026-11-28T06:30:00Z");
const day = indiaDay(noon);
function series(date = day, reversed = false) {
  const indices = Array.from({ length: 24 }, (_, i) => (reversed ? 23 - i : i));
  return {
    hourly: {
      time: indices.map((i) => date + "T" + String(i).padStart(2, "0") + ":00"),
      us_aqi: indices.map((i) => 70 + i),
      pm2_5: indices,
      pm10: indices.map((i) => 40 + i),
    },
  };
}
test("out-of-order provider hours retain their own pollutant readings, including zero", () => {
  const f = decodeForecast(series(day, true), "delhi", noon);
  assert.deepEqual(f.hours[0], { aqi: 70, pm25: 0, pm10: 40 });
  assert.deepEqual(f.hours[23], { aqi: 93, pm25: 23, pm10: 63 });
});
for (const [label, corrupt] of [
  ["duplicate timestamps", (h) => h.time.push(h.time[0])],
  ["a missing afternoon hour", (h) => h.time.splice(14, 1)],
  ["a missing series", (h) => delete h.pm10],
  [
    "a negative concentration",
    (h) => {
      h.pm2_5[0] = -1;
    },
  ],
  [
    "a numeric string",
    (h) => {
      h.us_aqi[5] = "100";
    },
  ],
])
  test("forecast rejects " + label, () => {
    const payload = series();
    corrupt(payload.hourly);
    assert.throws(() => decodeForecast(payload, "delhi", noon));
  });
test("same-city concurrent reads share a fetch and a failed request can be retried", async () => {
  let calls = 0;
  const outage = async () => {
    calls++;
    return new Response(null, { status: 503 });
  };
  const results = await Promise.allSettled([
    getForecast("kolkata", outage, noon),
    getForecast("kolkata", outage, noon),
  ]);
  assert.ok(results.every((result) => result.status === "rejected"));
  assert.equal(calls, 1);
  const recover = async () => {
    calls++;
    return Response.json(series());
  };
  const f = await getForecast("kolkata", recover, noon);
  assert.equal(
    await getForecast("kolkata", recover, new Date(+noon + 1_799_999)),
    f,
  );
  await getForecast("kolkata", recover, new Date(+noon + 1_800_000));
  assert.equal(calls, 3);
});
test("late yesterday response cannot evict today's cached forecast after IST midnight", async () => {
  const earlier = new Date("2026-11-28T18:29:59Z"),
    later = new Date(+earlier + 1000);
  const delayed = Promise.withResolvers();
  const flight = getForecast("bengaluru", () => delayed.promise, earlier);
  const today = await getForecast(
    "bengaluru",
    async () => Response.json(series(indiaDay(later))),
    later,
  );
  delayed.resolve(Response.json(series(indiaDay(earlier))));
  assert.equal((await flight).day, indiaDay(earlier));
  const cached = await getForecast(
    "bengaluru",
    () => {
      throw Error("unexpected refetch");
    },
    later,
  );
  assert.equal(cached, today);
});
test("a live label requires matching city, day and live provenance", () => {
  const f = decodeForecast(series(), "mumbai", noon);
  assert.equal(isLiveForecastFor(f, "mumbai", day), true);
  for (const value of [
    sampleForecast("mumbai", day),
    { ...f, hours: Array(24) },
    { ...f, city: "delhi" },
    { ...f, day: "2026-11-27" },
    { ...f, source: "scenario" },
    null,
  ]) {
    assert.equal(isLiveForecastFor(value, "mumbai", day), false);
  }
});
