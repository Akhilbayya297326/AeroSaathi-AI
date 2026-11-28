import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const schema = `CREATE TABLE IF NOT EXISTS contributions (
 city TEXT NOT NULL, mission TEXT NOT NULL, day TEXT NOT NULL, token TEXT NOT NULL,
 PRIMARY KEY(city, mission, day, token)
)`;
type Store = {
  count: (city: string, day: string) => Promise<Record<string, number>>;
  record: (
    city: string,
    mission: string,
    day: string,
    token: string,
  ) => Promise<void>;
};
async function openStore(): Promise<Store> {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    const pool = new pg.Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 4500,
      idleTimeoutMillis: 30000,
    });
    try {
      await pool.query(schema);
    } catch (error) {
      await pool.end();
      throw error;
    }
    return {
      async count(city, day) {
        const result = await pool.query<{ mission: string; total: number }>(
          "SELECT mission, COUNT(*)::int AS total FROM contributions WHERE city=$1 AND day=$2 GROUP BY mission",
          [city, day],
        );
        return Object.fromEntries(result.rows.map((r) => [r.mission, r.total]));
      },
      async record(city, mission, day, token) {
        await pool.query(
          "INSERT INTO contributions (city,mission,day,token) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
          [city, mission, day, token],
        );
      },
    };
  }
  const file = resolve(process.env.AERO_DATA_FILE || ".data/missions.sqlite");
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
    db.exec(schema);
  } catch (error) {
    db.close();
    throw error;
  }
  const insert = db.prepare(
    "INSERT OR IGNORE INTO contributions (city,mission,day,token) VALUES (?,?,?,?)",
  );
  const count = db.prepare(
    "SELECT mission, COUNT(*) AS total FROM contributions WHERE city=? AND day=? GROUP BY mission",
  );
  return {
    async count(city, day) {
      return Object.fromEntries(
        count.all(city, day).map((r) => [String(r.mission), Number(r.total)]),
      );
    },
    async record(city, mission, day, token) {
      insert.run(city, mission, day, token);
    },
  };
}
// Concurrent first requests share initialization. A later request can retry an outage.
let opening: Promise<Store> | undefined;
export function missionStore() {
  return (opening ??= openStore().catch((error) => {
    opening = undefined;
    throw error;
  }));
}
