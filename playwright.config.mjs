import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const origin = "http://127.0.0.1:4174";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.mjs",
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  use: { baseURL: origin, trace: "retain-on-failure" },
  webServer: {
    command:
      "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4174",
    url: origin,
    env: {
      DATABASE_URL: "",
      AERO_DATA_FILE: resolve("test-results/missions.sqlite"),
      GEMINI_API_KEY: "",
    },
  },
});
