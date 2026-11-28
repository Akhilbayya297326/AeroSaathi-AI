"use client";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  freshHome,
  indiaDay,
  sampleForecast,
  smogScenario,
  validForecast,
  cities,
  type Home,
  type Forecast,
  type City,
  type Receipt,
} from "../lib/model";
import { conflicts, affected, type Plan } from "../lib/engine";
export const views = [
  "Overview",
  "Decision Twin",
  "What-If Studio",
  "Home Air Detective",
  "Impact Ledger",
  "Community Missions",
  "Air Copilot",
] as const;
export type View = (typeof views)[number];
function readLocal<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export { readLocal };
const hashes = [
  "overview",
  "decision-twin",
  "what-if",
  "home-air",
  "impact",
  "missions",
  "copilot",
];
function currentView() {
  return views[hashes.indexOf(location.hash.slice(1))] ?? "Overview";
}
function useController(initialDay: string) {
  const [home, setHome] = useState<Home>(() => freshHome(initialDay));
  const [forecast, setForecast] = useState<Forecast>(() =>
    sampleForecast("delhi", initialDay),
  );
  const [prev, setPrev] = useState<Forecast>();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("Overview"),
    [dialog, setDialog] = useState<"household" | "data" | null>(null);
  const [status, setStatus] = useState("Illustrative forecast"),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const active = useRef(0),
    liveMode = useRef(false),
    houseRef = useRef(home),
    forecastRef = useRef(forecast);
  useEffect(() => {
    houseRef.current = home;
    forecastRef.current = forecast;
  }, [home, forecast]);
  useEffect(() => {
    // Restore the browser snapshot after the server-rendered sample has hydrated.
    const restore = requestAnimationFrame(() => {
      const day = indiaDay(),
        initial = freshHome(day);
      let saved = readLocal<Home>("aero-house-v1", initial);
      try {
        if (
          saved.version !== 1 ||
          !Object.hasOwn(cities, saved.city) ||
          !Array.isArray(saved.members) ||
          !saved.members.length ||
          !Array.isArray(saved.receipts) ||
          conflicts(saved.activities, saved.members)
        )
          saved = initial;
      } catch {
        saved = initial;
      }
      if (saved.day !== day)
        saved = {
          ...saved,
          day,
          activities: saved.activities.map((a) => ({
            ...a,
            deferred: false,
            combined: false,
          })),
        };
      setHome(saved);
      const cache = readLocal<Forecast | null>(
        "aero-forecast-" + saved.city,
        null,
      );
      if (
        cache &&
        validForecast(cache) &&
        cache.city === saved.city &&
        cache.day === day &&
        cache.source === "live"
      ) {
        setForecast(cache);
        setStatus("Cached live forecast");
        liveMode.current = true;
      } else setForecast(sampleForecast(saved.city, day));
      setView(currentView());
      setReady(true);
    });
    const sync = () => setView(currentView());
    window.addEventListener("hashchange", sync);
    return () => {
      cancelAnimationFrame(restore);
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  useEffect(() => {
    if (ready && !writeLocal("aero-house-v1", home)) {
      const frame = requestAnimationFrame(() =>
        setNotice("Storage unavailable. Changes last for this session."),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [ready, home]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5500);
    return () => clearTimeout(t);
  }, [notice]);
  function nav(v: View) {
    setView(v);
    location.hash = hashes[views.indexOf(v)];
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function applyForecast(f: Forecast, phrase: string) {
    const old = forecastRef.current;
    const sameDay = f.city === old.city && f.day === old.day;
    const changed =
      !sameDay ||
      f.hours.some(
        (h, i) =>
          h.pm25 !== old.hours[i].pm25 ||
          h.pm10 !== old.hours[i].pm10 ||
          h.aqi !== old.hours[i].aqi,
      );
    if (changed) setPrev(sameDay ? old : undefined);
    setForecast(f);
    setStatus(phrase);
  }
  async function refresh(city: City = houseRef.current.city) {
    const ticket = ++active.current;
    liveMode.current = true;
    setBusy(true);
    try {
      const res = await fetch("/api/forecast?city=" + city, {
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw 0;
      const f: unknown = await res.json();
      if (!validForecast(f) || f.city !== city || f.day !== indiaDay()) throw 0;
      if (active.current !== ticket) return;
      writeLocal("aero-forecast-" + city, f);
      if (
        forecastRef.current.source !== "live" ||
        f.fetched !== forecastRef.current.fetched
      )
        applyForecast(f, "Live model forecast");
      else setStatus("Live model forecast");
    } catch {
      if (active.current !== ticket) return;
      const cached = readLocal<Forecast | null>("aero-forecast-" + city, null);
      if (
        cached &&
        validForecast(cached) &&
        cached.city === city &&
        cached.day === indiaDay()
      ) {
        applyForecast(cached, "Offline · cached forecast");
      } else {
        applyForecast(sampleForecast(city), "Offline · sample forecast");
      }
    } finally {
      if (active.current === ticket) setBusy(false);
    }
  }
  function cityChange(city: City) {
    ++active.current;
    setHome((h) => ({ ...h, city }));
    setPrev(undefined);
    setForecast(sampleForecast(city));
    setStatus("Illustrative forecast");
    if (liveMode.current) void refresh(city);
  }
  function sample() {
    ++active.current;
    liveMode.current = false;
    setBusy(false);
    setPrev(undefined);
    setForecast(sampleForecast(home.city));
    setStatus("Illustrative forecast");
  }
  function simulate() {
    if (forecast.source === "scenario") return;
    active.current++;
    liveMode.current = false;
    setBusy(false);
    applyForecast(smogScenario(forecast), "Simulated noon smog");
    setNotice("Forecast changed. The Twin has traced the affected activities.");
  }
  const refreshActiveDay = useEffectEvent(() => {
    const today = indiaDay();
    if (houseRef.current.day !== today) {
      setHome((h) => ({
        ...h,
        day: today,
        activities: h.activities.map((a) => ({
          ...a,
          deferred: false,
          combined: false,
        })),
      }));
      setPrev(undefined);
      setForecast(sampleForecast(houseRef.current.city, today));
      setStatus("Illustrative forecast");
    }
    if (liveMode.current) void refresh();
  });
  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(refreshActiveDay, 5 * 60_000);
    return () => clearInterval(timer);
  }, [ready]);
  const scope = affected(home.activities, forecast, prev);
  function accept(plan: Plan) {
    if (!plan.changes.length) return;
    const receipt: Receipt = {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      day: forecast.day,
      city: forecast.city,
      plan: plan.name,
      done: false,
      before: plan.before,
      chosen: plan.chosen,
      source: forecast.source,
      fetched: forecast.fetched,
      hours: structuredClone(forecast.hours),
      changes: plan.changes.map((c) => c.title + " · " + c.kind),
      evidence: plan.changes.map((c) => ({ before: c.before, after: c.after })),
    };
    setHome((h) => ({
      ...h,
      activities: plan.activities,
      receipts: [receipt, ...h.receipts],
    }));
    setNotice("Plan accepted. Your impact receipt is ready.");
    nav("Impact Ledger");
  }
  return {
    home,
    setHome,
    forecast,
    prev,
    scope,
    ready,
    view,
    nav,
    dialog,
    setDialog,
    status,
    busy,
    notice,
    setNotice,
    refresh,
    cityChange,
    simulate,
    sample,
    accept,
  };
}
const Context = createContext<ReturnType<typeof useController> | null>(null);
export function Provider({
  children,
  initialDay,
}: {
  children: ReactNode;
  initialDay: string;
}) {
  const value = useController(initialDay);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAir() {
  const context = useContext(Context);
  if (!context) throw new Error("Workspace is unavailable");
  return context;
}
