import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const schema = `CREATE TABLE IF NOT EXISTS contributions (
 city TEXT NOT NULL, mission TEXT NOT NULL, day TEXT NOT NULL, token TEXT NOT NULL,
 PRIMARY KEY(city, mission, day, token)
)`;
type Store = {
  count(city: string, day: string): Promise<Record<string, number>>;
  record(
    city: string,
    mission: string,
    day: string,
    tokenHash: string,
  ): Promise<void>;
};

async function postgresStore(connectionString: string): Promise<Store> {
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
      const { rows } = await pool.query<{ mission: string; total: number }>(
        "SELECT mission, COUNT(*)::int AS total FROM contributions WHERE city=$1 AND day=$2 GROUP BY mission",
        [city, day],
      );
      return Object.fromEntries(
        rows.map(({ mission, total }) => [mission, total]),
      );
    },
    async record(city, mission, day, tokenHash) {
      await pool.query(
        "INSERT INTO contributions (city,mission,day,token) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [city, mission, day, tokenHash],
      );
    },
  };
}

// The caller owns the connection lifetime. Prepared statements are reused across requests.
export function sqliteStore(db: DatabaseSync): Store {
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
  db.exec(schema);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO contributions (city,mission,day,token) VALUES (?,?,?,?)",
  );
  const count = db.prepare(
    "SELECT mission, COUNT(*) AS total FROM contributions WHERE city=? AND day=? GROUP BY mission",
  );
  return {
    async count(city, day) {
      return Object.fromEntries(
        count
          .all(city, day)
          .map((row) => [String(row.mission), Number(row.total)]),
      );
    },
    async record(city, mission, day, tokenHash) {
      insert.run(city, mission, day, tokenHash);
    },
  };
}

async function openStore(): Promise<Store> {
  if (process.env.DATABASE_URL) return postgresStore(process.env.DATABASE_URL);
  const file = resolve(process.env.AERO_DATA_FILE || ".data/missions.sqlite");
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    return sqliteStore(db);
  } catch (error) {
    db.close();
    throw error;
  }
}

// Concurrent first requests share initialization. A later request can retry an outage.
let opening: Promise<Store> | undefined;
export function missionStore() {
  return (opening ??= openStore().catch((error) => {
    opening = undefined;
    throw error;
  }));
}
