import { cities, indiaDay, validForecast } from "./model.ts";
import type { City, Forecast } from "./model.ts";

const cacheLifetime = 30 * 60_000;
const providerUrl = "https://air-quality-api.open-meteo.com/v1/air-quality";

export function decodeForecast(
  input: unknown,
  city: City,
  at = new Date(),
): Forecast {
  const hourly = (input as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!hourly) throw new Error("Missing hourly series");
  const { time, pm2_5: pm25, pm10, us_aqi: aqi } = hourly;
  if (
    !Array.isArray(time) ||
    !Array.isArray(pm25) ||
    !Array.isArray(pm10) ||
    !Array.isArray(aqi)
  ) {
    throw new Error("Missing pollutant series");
  }
  const day = indiaDay(at);
  const byTime = new Map<string, number>();
  time.forEach((timestamp, index) => {
    if (typeof timestamp !== "string" || !timestamp.startsWith(day + "T"))
      return;
    if (byTime.has(timestamp)) throw new Error("Duplicate forecast hour");
    byTime.set(timestamp, index);
  });
  const hours = Array.from({ length: 24 }, (_, hour) => {
    const timestamp = day + "T" + String(hour).padStart(2, "0") + ":00";
    const index = byTime.get(timestamp);
    if (index === undefined) throw new Error("Missing forecast hour");
    return { aqi: aqi[index], pm25: pm25[index], pm10: pm10[index] };
  });
  const forecast = {
    city,
    day,
    hours,
    source: "live" as const,
    fetched: at.toISOString(),
  };
  if (!validForecast(forecast)) throw new Error("Incomplete pollutant series");
  return forecast;
}

async function fetchForecast(city: City, fetcher: typeof fetch, at: Date) {
  const url = new URL(providerUrl);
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
  return decodeForecast(await response.json(), city, at);
}

const cache = new Map<City, Forecast>();
const pending = new Map<string, Promise<Forecast>>();

export async function getForecast(
  city: City,
  fetcher: typeof fetch = fetch,
  at = new Date(),
) {
  const day = indiaDay(at);
  const cached = cache.get(city);
  if (
    cached?.day === day &&
    at.getTime() - Date.parse(cached.fetched) < cacheLifetime
  )
    return cached;
  const key = city + ":" + day;
  const running = pending.get(key);
  if (running) return running;

  const task = fetchForecast(city, fetcher, at);
  pending.set(key, task);
  try {
    const forecast = await task;
    // A request started before midnight may finish after tomorrow's request.
    const latest = cache.get(city);
    if (!latest || latest.fetched <= forecast.fetched)
      cache.set(city, forecast);
    return forecast;
  } finally {
    pending.delete(key);
  }
}
