import { clock, modeLabels, type Activity } from "./model.ts";

export const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
export function describe(activity: Activity) {
  if (activity.deferred) return "Deferred for today";
  const outdoors = activity.outside
    ? activity.outside + " min outside"
    : "indoors";
  const parts = [
    clock(activity.start),
    activity.duration + " min",
    activity.combined ? "shared trip" : outdoors,
  ];
  if (activity.mode !== "none") parts.push(modeLabels[activity.mode]);
  return parts.join(" · ");
}
