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
  if (new Set(list.map((a) => a.id)).size !== list.length)
    return "Each activity needs a unique ID.";
  for (const a of list) {
    if (
      !a ||
      typeof a.id !== "string" ||
      !a.id ||
      typeof a.title !== "string" ||
      !a.title.trim() ||
      a.title.length > 80 ||
      !members.some((p) => p.id === a.person)
    )
      return "Choose a household member and an activity name (1–80 characters).";
    if (
      ![a.start, a.duration, a.outside].every(Number.isInteger) ||
      a.duration < 1 ||
      a.start < 0 ||
      a.start + a.duration > 1440 ||
      a.outside < 0 ||
      a.outside > a.duration
    )
      return "Use a same-day time interval and outdoor minutes within its duration.";
    if (
      !modes.includes(a.mode) ||
      !Number.isFinite(a.distance) ||
      a.distance < 0 ||
      a.distance > 200 ||
      (!["car", "metro", "bus", "motorbike", "walk"].includes(a.mode) &&
        a.distance !== 0)
    )
      return "Check the travel mode and distance (0–200 km).";
    if (a.deferred && !a.optional)
      return "Only an optional activity can be deferred.";
    const dep = list.find((b) => b.id === a.after);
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
      link = list.find((b) => b.id === link!.after);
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
  const direct = new Set(
    list
      .filter(
        (a) =>
          !a.deferred &&
          a.outside > 0 &&
          (previous
            ? Math.abs(measure(a, f).exposure - measure(a, previous).exposure) >
              0.01
            : !a.fixed && measure(a, f).exposure / a.outside >= 35),
      )
      .map((a) => a.id),
  );
  const all = new Set(direct);
  for (let n = 0; n < list.length; n++) {
    const size = all.size;
    for (const a of list) if (all.has(a.after)) all.add(a.id);
    if (all.size === size) break;
  }
  return { direct, all };
}
export const strategies = [
  "Balanced",
  "Protection first",
  "Lowest cost",
] as const;
export type Strategy = (typeof strategies)[number];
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
  const w =
    strategy === "Protection first"
      ? [1.8, 0.25, 0.12, 0.32]
      : strategy === "Lowest cost"
        ? [0.35, 0.2, 2.2, 0.6]
        : [1, 0.65, 0.6, 0.55];
  for (const original of [...list].sort((a, b) => a.start - b.start)) {
    if (!scope.has(original.id)) continue;
    const idx = result.findIndex((a) => a.id === original.id),
      person = members.find((p) => p.id === original.person)!;
    const base = measure(original, f);
    const maxCost = totals(result, f).cost;
    let best: Option = options(original, result, person)[0],
      bestScore = Infinity;
    for (const opt of options(original, result, person)) {
      const next = result.map((a, i) => (i === idx ? opt.activity : a));
      const issue = conflicts(next, members);
      if (issue) {
        notes.add(issue);
        continue;
      }
      const m = measure(opt.activity, f);
      if (maxCost - base.cost + m.cost > Math.max(budget, maxCost) + 0.001) {
        notes.add("A higher-cost option exceeds the daily travel budget.");
        continue;
      }
      const score =
        (w[0] * (person.sensitive ? 1.45 : 1) * m.exposure) /
          Math.max(600, base.exposure) +
        (w[1] * m.carbon) / Math.max(0.4, base.carbon) +
        (w[2] * m.cost) / Math.max(25, base.cost) +
        w[3] * opt.effort +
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
    before: totals(list, f),
    chosen,
    effort,
    notes: [...notes],
  };
}
