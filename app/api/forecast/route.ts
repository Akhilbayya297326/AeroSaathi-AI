import { cities, type City } from "../../../lib/model";
import { getForecast } from "../../../lib/forecast";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const city = new URL(req.url).searchParams.get("city") ?? "delhi";
  if (!Object.hasOwn(cities, city))
    return Response.json({ error: "Unknown city." }, { status: 400 });
  try {
    return Response.json(await getForecast(city as City), {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  } catch {
    return Response.json(
      { error: "The live forecast is unavailable." },
      { status: 503 },
    );
  }
}
