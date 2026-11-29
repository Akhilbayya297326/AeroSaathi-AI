import { createHash } from "node:crypto";
import { isCity, type City } from "./model.ts";
import { missions } from "./missions.ts";

type Contribution = {
  city: City;
  mission: (typeof missions)[number]["id"];
  token: string;
};
const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseContribution(value: unknown): Contribution | null {
  if (!value || typeof value !== "object") return null;
  const { city, mission, token } = value as Record<string, unknown>;
  const match = missions.find((entry) => entry.id === mission);
  if (
    !isCity(city) ||
    !match ||
    typeof token !== "string" ||
    !uuidV4.test(token)
  )
    return null;
  return { city, mission: match.id, token: token.toLowerCase() };
}

// A browser can contribute once per mission, city and IST day without a stored device ID.
export function contributionKey(
  { city, mission, token }: Contribution,
  day: string,
) {
  return createHash("sha256")
    .update([day, city, mission, token].join("|"))
    .digest("hex");
}
