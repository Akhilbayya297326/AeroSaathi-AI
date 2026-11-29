import { conflicts, isActivity } from "./engine.ts";
import { freshHome, isCity, validForecast } from "./model.ts";
import type { Home, Lang, Metrics, Person, Receipt } from "./model.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isPerson(value: unknown): value is Person {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    !!value.id &&
    typeof value.name === "string" &&
    !!value.name.trim() &&
    typeof value.role === "string" &&
    typeof value.sensitive === "boolean" &&
    typeof value.transit === "boolean"
  );
}
function isMetrics(value: unknown): value is Metrics {
  return (
    isRecord(value) &&
    ["exposure", "carbon", "cost", "minutes", "km"].every((key) => {
      const n = value[key];
      return typeof n === "number" && Number.isFinite(n) && n >= 0;
    })
  );
}
function isReceipt(value: unknown): value is Receipt {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    !!value.id &&
    typeof value.plan === "string" &&
    typeof value.at === "string" &&
    Number.isFinite(Date.parse(value.at)) &&
    typeof value.done === "boolean" &&
    isMetrics(value.before) &&
    isMetrics(value.chosen) &&
    Array.isArray(value.changes) &&
    value.changes.every((label) => typeof label === "string") &&
    Array.isArray(value.evidence) &&
    value.evidence.length === value.changes.length &&
    value.evidence.every(
      (pair) =>
        isRecord(pair) && isActivity(pair.before) && isActivity(pair.after),
    ) &&
    validForecast(value)
  );
}
function isLanguage(value: unknown): value is Lang {
  return value === "English" || value === "हिन्दी" || value === "తెలుగు";
}

export function advanceDay(home: Home, day: string): Home {
  if (home.day === day) return home;
  let activities = home.activities.map((activity) => ({
    ...activity,
    combined: false,
  }));
  // Restore earlier prerequisites first. A new commitment may now occupy a freed slot.
  const deferred = activities
    .filter((activity) => activity.deferred)
    .sort((a, b) => a.start - b.start);
  for (const candidate of deferred) {
    const trial = activities.map((activity) =>
      activity.id === candidate.id
        ? { ...activity, deferred: false }
        : activity,
    );
    if (!conflicts(trial, home.members)) activities = trial;
  }
  return { ...home, day, activities };
}

export function restoreHome(value: unknown, day: string): Home {
  const defaults = freshHome(day);
  if (!isRecord(value) || value.version !== 1) return defaults;
  // Recover independent fields so one damaged receipt does not erase the family's preferences.
  const home: Home = {
    ...defaults,
    day: typeof value.day === "string" ? value.day : "",
    city: isCity(value.city) ? value.city : defaults.city,
    lang: isLanguage(value.lang) ? value.lang : defaults.lang,
    budget:
      typeof value.budget === "number" &&
      Number.isFinite(value.budget) &&
      value.budget >= 0 &&
      value.budget <= 100000
        ? value.budget
        : defaults.budget,
    receipts: Array.isArray(value.receipts)
      ? value.receipts.filter(isReceipt)
      : [],
  };
  const { members, activities } = value;
  if (
    Array.isArray(members) &&
    members.length > 0 &&
    members.length <= 10 &&
    members.every(isPerson) &&
    new Set(members.map((member) => member.id)).size === members.length &&
    Array.isArray(activities) &&
    activities.length <= 50 &&
    activities.every(isActivity) &&
    !conflicts(activities, members)
  ) {
    home.members = members;
    home.activities = activities;
  }
  return advanceDay(home, day);
}
