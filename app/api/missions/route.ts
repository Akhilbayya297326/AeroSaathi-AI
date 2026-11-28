import { env } from "cloudflare:workers";
import { cities, indiaDay } from "../../../lib/model";
import { missions } from "../../../lib/missions";
import { input, limited } from "../../../lib/api-guard";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const city = new URL(req.url).searchParams.get("city") ?? "";
  if (!Object.hasOwn(cities, city))
    return Response.json({ error: "Unknown city" }, { status: 400 });
  try {
    const data = await env
      .DB!.prepare(
        "SELECT mission,COUNT(*) AS total FROM contributions WHERE city=? AND day=? GROUP BY mission",
      )
      .bind(city, indiaDay())
      .all();
    return Response.json({
      totals: Object.fromEntries(data.results.map((r) => [r.mission, r.total])),
    });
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
  let b;
  try {
    b = await input(req, 600);
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (
    !b ||
    !Object.hasOwn(cities, b.city) ||
    !missions.some((m) => m.id === b.mission) ||
    typeof b.token !== "string" ||
    !/^[-a-f0-9]{36}$/i.test(b.token)
  )
    return Response.json({ error: "Invalid contribution." }, { status: 400 });
  const day = indiaDay(),
    digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode([day, b.city, b.mission, b.token].join("|")),
    );
  const hash = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  try {
    await env
      .DB!.prepare(
        "INSERT OR IGNORE INTO contributions (city,mission,day,token) VALUES (?,?,?,?)",
      )
      .bind(b.city, b.mission, day, hash)
      .run();
    return Response.json({ recorded: true, day });
  } catch {
    return Response.json(
      { error: "Contribution could not be saved. Please retry." },
      { status: 503 },
    );
  }
}
