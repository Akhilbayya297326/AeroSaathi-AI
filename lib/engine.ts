import { modes } from "./model.ts";
import type { Activity, Forecast, Metrics, Mode, Person } from "./model.ts";

const factors: Record<Mode, number> = {
  none: 0,
  walk: 0,
  car: 0.162,
  metro: 0.024,
  bus: 0.046,
  motorbike: 0.065,
};
const fares: Record<Mode, number> = {
  none: 0,
  walk: 0,
  car: 10,
  metro: 3,
  bus: 2,
  motorbike: 4,
};
const zero = (): Metrics => ({
  exposure: 0,
  carbon: 0,
  cost: 0,
  minutes: 0,
  km: 0,
});
function activityIssue(value: unknown): string | null {
  if (!value || typeof value !== "object") return "Choose a valid activity.";
  const a = value as Record<string, unknown>;
  if (
    typeof a.id !== "string" ||
    !a.id ||
    typeof a.person !== "string" ||
    !a.person ||
    typeof a.title !== "string" ||
    !a.title.trim() ||
    a.title.length > 80
  )
    return "Choose a household member and an activity name (1–80 characters).";
  if (
    typeof a.place !== "string" ||
    typeof a.after !== "string" ||
    ![a.fixed, a.optional, a.indoorOption].every(
      (v) => typeof v === "boolean",
    ) ||
    ![a.deferred, a.combined].every(
      (v) => v === undefined || typeof v === "boolean",
    )
  )
    return "Check the activity location, prerequisite and preferences.";
  if (
    typeof a.start !== "number" ||
    typeof a.duration !== "number" ||
    typeof a.outside !== "number" ||
    ![a.start, a.duration, a.outside].every(Number.isInteger) ||
    a.start < 0 ||
    a.duration < 1 ||
    a.start + a.duration > 1440 ||
    a.outside < 0 ||
    a.outside > a.duration
  )
    return "Use a same-day time interval and outdoor minutes within its duration.";
  if (
    !modes.some((mode) => mode === a.mode) ||
    typeof a.distance !== "number" ||
    !Number.isFinite(a.distance) ||
    a.distance < 0 ||
    a.distance > 200 ||
    (a.mode === "none" && a.distance !== 0)
  )
    return "Check the travel mode and distance (0–200 km).";
  if (a.deferred && !a.optional)
    return "Only an optional activity can be deferred.";
  return null;
}

export function isActivity(value: unknown): value is Activity {
  return activityIssue(value) === null;
}

export function measure(a: Activity, f: Forecast): Metrics {
  if (a.deferred) return zero();
  // Spread the outdoor minutes uniformly over the activity's time interval.
  let exposure = 0;
  const end = a.start + a.duration;
  for (let t = a.start; t < end; ) {
    const hour = Math.floor(t / 60);
    const next = Math.min(end, (hour + 1) * 60);
    exposure += (f.hours[hour].pm25 * (next - t) * a.outside) / a.duration;
    t = next;
  }
  const km = a.combined ? 0 : a.distance;
  return {
    exposure,
    carbon: km * factors[a.mode],
    cost: km * fares[a.mode],
    minutes: a.outside,
    km,
  };
}
export function totals(list: Activity[], f: Forecast): Metrics {
  const sum = zero();
  for (const a of list) {
    const v = measure(a, f);
    for (const k of Object.keys(sum) as (keyof Metrics)[]) sum[k] += v[k];
  }
  return sum;
}
export function conflicts(list: Activity[], members: Person[]): string | null {
  if (list.length > 50)
    return "A household can plan up to 50 activities per day.";
  const byId = new Map<string, Activity>();
  const memberIds = new Set(members.map((member) => member.id));
  for (const activity of list) {
    const issue = activityIssue(activity);
    if (issue) return issue;
    if (!memberIds.has(activity.person))
      return "Choose a household member for this activity.";
    if (byId.has(activity.id)) return "Each activity needs a unique ID.";
    byId.set(activity.id, activity);
  }
  for (const a of list) {
    const dep = byId.get(a.after);
    if (
      a.after &&
      (!dep ||
        dep.id === a.id ||
        (!a.deferred && (dep.deferred || dep.start + dep.duration > a.start)))
    )
      return "The prerequisite must finish before this activity.";
    if (
      !a.deferred &&
      list.some(
        (b) =>
          b.id !== a.id &&
          !b.deferred &&
          b.person === a.person &&
          a.start < b.start + b.duration &&
          b.start < a.start + a.duration,
      )
    )
      return "This person already has an activity at that time.";
    if (a.combined && !canCombine(a, list))
      return "A combined trip needs a matching preceding trip to the same place.";
    const seen = new Set([a.id]);
    let link = dep;
    while (link) {
      if (seen.has(link.id)) return "Dependencies cannot form a loop.";
      seen.add(link.id);
      link = byId.get(link.after);
    }
  }
  return null;
}
function canCombine(a: Activity, list: Activity[]) {
  return (
    a.distance > 0 &&
    !!a.place.trim() &&
    list.some(
      (b) =>
        b.id === a.after &&
        !b.deferred &&
        !b.combined &&
        b.person === a.person &&
        b.place.trim().toLowerCase() === a.place.trim().toLowerCase() &&
        b.mode === a.mode &&
        b.distance >= a.distance &&
        b.start + b.duration <= a.start &&
        a.start - b.start - b.duration <= 30,
    )
  );
}
export function affected(list: Activity[], f: Forecast, previous?: Forecast) {
  const direct = new Set<string>();
  const dependents = new Map<string, string[]>();
  for (const activity of list) {
    if (activity.deferred) continue;
    const siblings = dependents.get(activity.after);
    if (siblings) siblings.push(activity.id);
    else dependents.set(activity.after, [activity.id]);
    if (activity.outside === 0) continue;
    if (!previous) {
      if (
        !activity.fixed &&
        measure(activity, f).exposure / activity.outside >= 35
      )
        direct.add(activity.id);
      continue;
    }
    const startHour = Math.floor(activity.start / 60);
    const endHour = Math.ceil((activity.start + activity.duration) / 60);
    for (let hour = startHour; hour < endHour; hour++) {
      if (f.hours[hour].pm25 !== previous.hours[hour].pm25) {
        direct.add(activity.id);
        break;
      }
    }
  }
  const all = new Set(direct);
  // Set iteration also visits newly added descendants, once per activity.
  for (const id of all) {
    for (const dependent of dependents.get(id) ?? []) all.add(dependent);
  }
  return { direct, all };
}
export const strategies = [
  "Balanced",
  "Protection first",
  "Lowest cost",
] as const;
export type Strategy = (typeof strategies)[number];
const objectiveWeights = {
  Balanced: { exposure: 1, carbon: 0.65, cost: 0.6, effort: 0.55 },
  "Protection first": { exposure: 1.8, carbon: 0.25, cost: 0.12, effort: 0.32 },
  "Lowest cost": { exposure: 0.35, carbon: 0.2, cost: 2.2, effort: 0.6 },
} satisfies Record<
  Strategy,
  Record<"exposure" | "carbon" | "cost" | "effort", number>
>;
export type Option = { kind: string; activity: Activity; effort: number };
export function options(
  a: Activity,
  list: Activity[],
  member: Person,
): Option[] {
  const pool: Option[] = [{ kind: "Keep commitment", activity: a, effort: 0 }];
  if (a.fixed || a.deferred) return pool;
  function add(kind: string, change: Partial<Activity>, effort: number) {
    pool.push({ kind, activity: { ...a, ...change }, effort });
  }
  if (a.indoorOption && a.outside > 0)
    add(
      "Move indoors",
      { outside: 0, mode: "none", distance: 0, combined: false, place: "Home" },
      0.34,
    );
  for (const shift of [-120, -60, 60, 120])
    add("Shift time", { start: a.start + shift }, Math.abs(shift) / 200);
  if (a.optional && a.outside > 10)
    add(
      "Shorten outing",
      {
        duration: Math.max(10, Math.round(a.duration * 0.6)),
        outside: Math.round(a.outside * 0.6),
      },
      0.3,
    );
  if (member.transit && ["car", "motorbike"].includes(a.mode)) {
    for (const mode of ["metro", "bus"] as const)
      add(
        "Take " + mode,
        { mode, combined: false, outside: Math.min(a.duration, a.outside + 5) },
        mode === "bus" ? 0.24 : 0.18,
      );
  }
  if (canCombine(a, list)) add("Combine trips", { combined: true }, 0.12);
  if (a.optional && !list.some((b) => b.after === a.id))
    add("Defer outing", { deferred: true }, 1.65);
  return pool;
}
type Change = {
  id: string;
  title: string;
  kind: string;
  before: Activity;
  after: Activity;
};
export type Plan = {
  name: Strategy;
  activities: Activity[];
  changes: Change[];
  before: Metrics;
  chosen: Metrics;
  notes: string[];
  effort: number;
};
export function propose(
  list: Activity[],
  members: Person[],
  f: Forecast,
  budget: number,
  strategy: Strategy,
  scope = affected(list, f).all,
): Plan {
  const result = list.map((a) => ({ ...a }));
  const changes: Change[] = [];
  const notes = new Set<string>();
  let effort = 0;
  const weights = objectiveWeights[strategy];
  const before = totals(list, f);
  let runningCost = before.cost;
  for (const original of [...list].sort((a, b) => a.start - b.start)) {
    if (!scope.has(original.id)) continue;
    const idx = result.findIndex((a) => a.id === original.id),
      person = members.find((p) => p.id === original.person)!;
    const base = measure(original, f);
    const candidates = options(original, result, person);
    let best: Option = candidates[0],
      bestScore = Infinity;
    for (const opt of candidates) {
      const next = result.map((a, i) => (i === idx ? opt.activity : a));
      const issue = conflicts(next, members);
      if (issue) {
        notes.add(issue);
        continue;
      }
      const m = measure(opt.activity, f);
      if (
        runningCost - base.cost + m.cost >
        Math.max(budget, runningCost) + 0.001
      ) {
        notes.add("A higher-cost option exceeds the daily travel budget.");
        continue;
      }
      const score =
        (weights.exposure * (person.sensitive ? 1.45 : 1) * m.exposure) /
          Math.max(600, base.exposure) +
        (weights.carbon * m.carbon) / Math.max(0.4, base.carbon) +
        (weights.cost * m.cost) / Math.max(25, base.cost) +
        weights.effort * opt.effort +
        (opt.activity.deferred ? 1.45 : 0);
      if (score < bestScore) {
        best = opt;
        bestScore = score;
      }
    }
    if (original.fixed)
      notes.add(
        original.title + " is fixed at its original time and duration.",
      );
    if (best.kind !== "Keep commitment") {
      runningCost += measure(best.activity, f).cost - base.cost;
      result[idx] = best.activity;
      effort += best.effort;
      changes.push({
        id: original.id,
        title: original.title,
        kind: best.kind,
        before: original,
        after: best.activity,
      });
    }
  }
  const chosen = totals(result, f);
  if (chosen.cost > budget)
    notes.add("Existing commitments exceed the budget. Review them manually.");
  return {
    name: strategy,
    activities: result,
    changes,
    before,
    chosen,
    effort,
    notes: [...notes],
  };
}
