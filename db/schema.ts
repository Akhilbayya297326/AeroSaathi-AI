import { sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";
export const contributions = sqliteTable(
  "contributions",
  {
    city: text("city").notNull(),
    mission: text("mission").notNull(),
    day: text("day").notNull(),
    token: text("token").notNull(),
  },
  (t) => [primaryKey({ columns: [t.city, t.mission, t.day, t.token] })],
);
