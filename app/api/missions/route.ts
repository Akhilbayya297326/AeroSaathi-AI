import { missionStore } from "../../../lib/mission-store";
import { isCity, indiaDay } from "../../../lib/model";
import { contributionKey, parseContribution } from "../../../lib/contribution";
import { input, limited } from "../../../lib/api-guard";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const city = new URL(req.url).searchParams.get("city") ?? "";
  if (!isCity(city))
    return Response.json({ error: "Unknown city" }, { status: 400 });
  try {
    const store = await missionStore();
    return Response.json({ totals: await store.count(city, indiaDay()) });
  } catch {
    return Response.json(
      { error: "Community totals unavailable." },
      { status: 503 },
    );
  }
}
export async function POST(req: Request) {
  if (limited(req, "missions", 12))
    return Response.json(
      { error: "Please try again in a minute." },
      { status: 429 },
    );
  let contribution;
  try {
    contribution = parseContribution(await input(req, 600));
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!contribution)
    return Response.json({ error: "Invalid contribution." }, { status: 400 });
  const day = indiaDay();
  const hash = contributionKey(contribution, day);
  try {
    const store = await missionStore();
    await store.record(contribution.city, contribution.mission, day, hash);
    return Response.json({ recorded: true, day });
  } catch {
    return Response.json(
      { error: "Contribution could not be saved. Please retry." },
      { status: 503 },
    );
  }
}
