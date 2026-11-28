import { cities, indiaDay, validForecast } from "./model.ts";
import type { City, Forecast } from "./model.ts";
type Series = {
  time: string[];
  pm2_5: number[];
  pm10: number[];
  us_aqi: number[];
};
const cache = new Map<string, Forecast>(),
  pending = new Map<string, Promise<Forecast>>();
export function decodeForecast(
  input: unknown,
  city: City,
  at = new Date(),
): Forecast {
  const h = (input as { hourly?: Series })?.hourly,
    day = indiaDay(at);
  if (!h || !Array.isArray(h.time)) throw new Error("Missing hourly series");
  const hours = Array.from({ length: 24 }, (_, i) => {
    const key = day + "T" + String(i).padStart(2, "0") + ":00";
    const j = h.time.indexOf(key);
    return { aqi: h.us_aqi?.[j], pm25: h.pm2_5?.[j], pm10: h.pm10?.[j] };
  });
  const result = {
    city,
    day,
    hours,
    source: "live" as const,
    fetched: at.toISOString(),
  };
  if (!validForecast(result)) throw new Error("Incomplete pollutant series");
  return result;
}
export async function getForecast(
  city: City,
  fetcher: typeof fetch = fetch,
  at = new Date(),
) {
  const cached = cache.get(city),
    key = city + indiaDay(at);
  if (
    cached &&
    cached.day === indiaDay(at) &&
    at.getTime() - Date.parse(cached.fetched) < 30 * 60_000
  )
    return cached;
  const running = pending.get(key);
  if (running) return running;
  const task = (async () => {
    const url = new URL(
      "https://air-quality-api.open-meteo.com/v1/air-quality",
    );
    url.search = new URLSearchParams({
      latitude: String(cities[city].lat),
      longitude: String(cities[city].lon),
      hourly: "pm2_5,pm10,us_aqi",
      timezone: "Asia/Kolkata",
      domains: "cams_global",
      forecast_days: "2",
    }).toString();
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("Provider unavailable");
    const result = decodeForecast(await response.json(), city, at);
    cache.set(city, result);
    return result;
  })();
  pending.set(key, task);
  try {
    return await task;
  } finally {
    pending.delete(key);
  }
}
