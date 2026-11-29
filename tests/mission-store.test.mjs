import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sqliteStore } from "../lib/mission-store.ts";

test("SQLite counts are scoped by day and city, and retrying one mission leaves other missions intact", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const store = sqliteStore(db);
  assert.deepEqual(await store.count("delhi", "2026-11-29"), {});
  for (const [city, mission, day, digest] of [
    ["delhi", "idle", "2026-11-29", "one"],
    ["delhi", "idle", "2026-11-29", "one"],
    ["delhi", "idle", "2026-11-29", "two"],
    ["delhi", "transit", "2026-11-29", "one"],
    ["mumbai", "idle", "2026-11-29", "one"],
    ["delhi", "idle", "2026-11-30", "one"],
  ])
    await store.record(city, mission, day, digest);
  assert.deepEqual(await store.count("delhi", "2026-11-29"), {
    idle: 2,
    transit: 1,
  });
  assert.deepEqual(await store.count("mumbai", "2026-11-29"), { idle: 1 });
  assert.deepEqual(await store.count("delhi", "2026-11-30"), { idle: 1 });
});
test("closing and reopening a SQLite file preserves both the total and its duplicate protection", async () => {
  const directory = await mkdtemp(join(tmpdir(), "aerosaathi-test-"));
  const path = join(directory, "missions.sqlite");
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const db = new DatabaseSync(path);
      try {
        const store = sqliteStore(db);
        assert.deepEqual(
          await store.count("mumbai", "2026-11-29"),
          attempt === 0 ? {} : { idle: 1 },
        );
        await store.record("mumbai", "idle", "2026-11-29", "same-digest");
        assert.deepEqual(await store.count("mumbai", "2026-11-29"), {
          idle: 1,
        });
      } finally {
        db.close();
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
