export const cities = {
  delhi: { name: "New Delhi", lat: 28.6139, lon: 77.209 },
  mumbai: { name: "Mumbai", lat: 19.076, lon: 72.8777 },
  bengaluru: { name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  hyderabad: { name: "Hyderabad", lat: 17.385, lon: 78.4867 },
  kolkata: { name: "Kolkata", lat: 22.5726, lon: 88.3639 },
} as const;
export type City = keyof typeof cities;
export function isCity(value: unknown): value is City {
  return typeof value === "string" && Object.hasOwn(cities, value);
}
export const modes = [
  "none",
  "walk",
  "car",
  "metro",
  "bus",
  "motorbike",
] as const;
export type Mode = (typeof modes)[number];
export const modeLabels: Record<Mode, string> = {
  none: "No transport",
  walk: "Walk",
  car: "Petrol car",
  metro: "Metro",
  bus: "City bus",
  motorbike: "Petrol two-wheeler",
};
export type Person = {
  id: string;
  name: string;
  role: string;
  sensitive: boolean;
  transit: boolean;
};
export type Activity = {
  id: string;
  person: string;
  title: string;
  start: number;
  duration: number;
  outside: number;
  fixed: boolean;
  indoorOption: boolean;
  optional: boolean;
  mode: Mode;
  distance: number;
  after: string;
  place: string;
  combined?: boolean;
  deferred?: boolean;
};
export type Hour = { aqi: number; pm25: number; pm10: number };
export type Forecast = {
  day: string;
  city: City;
  source: "sample" | "live" | "scenario";
  fetched: string;
  hours: Hour[];
};
export type Metrics = {
  exposure: number;
  carbon: number;
  cost: number;
  minutes: number;
  km: number;
};
export type Receipt = {
  id: string;
  at: string;
  day: string;
  city: City;
  plan: string;
  done: boolean;
  before: Metrics;
  chosen: Metrics;
  changes: string[];
  source: Forecast["source"];
  fetched: string;
  evidence: { before: Activity; after: Activity }[];
  hours: Hour[];
};
export type Lang = "English" | "हिन्दी" | "తెలుగు";
export type Home = {
  version: 1;
  day: string;
  city: City;
  members: Person[];
  activities: Activity[];
  receipts: Receipt[];
  budget: number;
  lang: Lang;
};
export const defaultMembers: Person[] = [
  {
    id: "ananya",
    name: "Ananya",
    role: "Adult",
    sensitive: false,
    transit: true,
  },
  { id: "riya", name: "Riya", role: "Child", sensitive: true, transit: true },
  { id: "dadi", name: "Dadi", role: "Senior", sensitive: true, transit: false },
];
const base = {
  outside: 0,
  fixed: false,
  indoorOption: false,
  optional: false,
  mode: "none" as Mode,
  distance: 0,
  after: "",
  place: "",
};
export const defaultActivities: Activity[] = [
  {
    ...base,
    id: "school",
    person: "riya",
    title: "School drop-off",
    start: 465,
    duration: 25,
    outside: 5,
    fixed: true,
    mode: "bus",
    distance: 5,
    place: "School",
  },
  {
    ...base,
    id: "office",
    person: "ananya",
    title: "Office commute",
    start: 540,
    duration: 40,
    outside: 10,
    fixed: true,
    mode: "metro",
    distance: 10,
    place: "Office",
  },
  {
    ...base,
    id: "groceries",
    person: "ananya",
    title: "Grocery run",
    start: 780,
    duration: 35,
    outside: 25,
    mode: "car",
    distance: 5,
    after: "office",
    place: "Market",
  },
  {
    ...base,
    id: "play",
    person: "riya",
    title: "After-school reading",
    start: 930,
    duration: 35,
    fixed: true,
    after: "school",
    place: "Home",
  },
  {
    ...base,
    id: "walk",
    person: "dadi",
    title: "Evening walk",
    start: 1020,
    duration: 30,
    outside: 30,
    indoorOption: true,
    optional: true,
    mode: "walk",
    place: "Park",
  },
];
export function indiaDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function indiaHour(now = new Date()) {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
}
export function freshHome(day = indiaDay()): Home {
  return {
    version: 1,
    day,
    city: "delhi",
    members: structuredClone(defaultMembers),
    activities: structuredClone(defaultActivities),
    receipts: [],
    budget: 180,
    lang: "English",
  };
}
const demoAQI = [
  132, 128, 131, 139, 146, 154, 164, 171, 174, 168, 160, 148, 141, 153, 164,
  177, 188, 184, 173, 160, 150, 143, 137, 132,
];
export function sampleForecast(city: City, day = indiaDay()): Forecast {
  const offset = {
    delhi: 0,
    mumbai: -35,
    bengaluru: -62,
    hyderabad: -50,
    kolkata: -17,
  }[city];
  return {
    day,
    city,
    source: "sample",
    fetched: day + "T09:00:00+05:30",
    hours: demoAQI.map((v) => ({
      aqi: v + offset,
      pm25: Math.round((v + offset) * 0.55 - 14),
      pm10: Math.round((v + offset) * 0.83 - 12),
    })),
  };
}
export function smogScenario(f: Forecast): Forecast {
  return {
    ...f,
    source: "scenario",
    hours: f.hours.map((h, i) =>
      i >= 12 && i <= 17
        ? {
            aqi: Math.min(500, h.aqi + 62),
            pm25: h.pm25 + 80,
            pm10: h.pm10 + 118,
          }
        : h,
    ),
  };
}
export function category(n: number) {
  return n <= 50
    ? "Good"
    : n <= 100
      ? "Moderate"
      : n <= 150
        ? "Unhealthy for sensitive groups"
        : n <= 200
          ? "Unhealthy"
          : n <= 300
            ? "Very unhealthy"
            : "Hazardous";
}
export function clock(min: number) {
  const h = Math.floor(min / 60);
  return (
    (h % 12 || 12) +
    ":" +
    String(min % 60).padStart(2, "0") +
    (h < 12 ? " AM" : " PM")
  );
}
export const factorSource =
  "https://www.oecd.org/content/dam/oecd/en/publications/reports/2023/08/life-cycle-assessment-of-passenger-transport_9e2ebe5e/2d11e416-en.pdf";
export const forecastSource = "https://open-meteo.com/en/docs/air-quality-api";
export const money = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
function isHour(value: unknown): value is Hour {
  if (value === null || typeof value !== "object") return false;
  const { aqi, pm25, pm10 } = value as Record<string, unknown>;
  return [aqi, pm25, pm10].every(
    (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 5000,
  );
}

export function validForecast(value: unknown): value is Forecast {
  if (value === null || typeof value !== "object") return false;
  const { city, source, day, fetched, hours } = value as Record<
    string,
    unknown
  >;
  return (
    isCity(city) &&
    (source === "sample" || source === "scenario" || source === "live") &&
    typeof day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    typeof fetched === "string" &&
    Number.isFinite(Date.parse(fetched)) &&
    Array.isArray(hours) &&
    hours.length === 24 &&
    Array.from(hours).every(isHour)
  );
}

export function isLiveForecastFor(
  value: unknown,
  city: City,
  day: string,
): value is Forecast {
  return (
    validForecast(value) &&
    value.source === "live" &&
    value.city === city &&
    value.day === day
  );
}
