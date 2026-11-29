"use client";
import { useEffect, useState } from "react";
import { cities, indiaDay } from "../../lib/model";
import { missions } from "../../lib/missions";
import { Icon, Title } from "../ui";
import { readLocal, useAir, writeLocal } from "../workspace";

function savedMissions(key: string) {
  const stored = readLocal<unknown>(key, []);
  return Array.isArray(stored)
    ? stored.filter((id): id is string => missions.some((m) => m.id === id))
    : [];
}

async function cityTotals(
  city: string,
): Promise<Record<string, number> | null> {
  try {
    const response = await fetch("/api/missions?city=" + city, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    const { totals } = await response.json();
    if (!totals || typeof totals !== "object" || Array.isArray(totals))
      return null;
    return Object.values(totals).every(
      (n) => typeof n === "number" && Number.isInteger(n) && n >= 0,
    )
      ? totals
      : null;
  } catch {
    return null;
  }
}

export function Missions() {
  const { home } = useAir(),
    city = home.city,
    day = indiaDay(),
    key = "aero-missions-" + city + "-" + day;
  const [counts, setCounts] = useState<Record<string, number> | null>(null),
    [mine, setMine] = useState<string[]>(() => savedMissions(key)),
    [pending, setPending] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const totals = await cityTotals(city);
      if (alive) setCounts(totals);
    };
    void load();
    const interval = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [city, key]);
  async function contribute(id: string) {
    setPending(id);
    setMessage("");
    try {
      let token = readLocal<string | null>("aero-mission-token", null);
      if (!token) {
        token = crypto.randomUUID();
        if (!writeLocal("aero-mission-token", token))
          throw new Error("Anonymous token could not be saved");
      }
      const r = await fetch("/api/missions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ city, mission: id, token }),
      });
      if (!r.ok) throw new Error("Contribution unavailable");
      const next = [...new Set([...savedMissions(key), id])];
      writeLocal(key, next);
      setMine(next);
      setMessage("Your completion was recorded.");
      setCounts(await cityTotals(city));
    } catch {
      setMessage(
        "The community service is unavailable. Retry to confirm your contribution.",
      );
    } finally {
      setPending("");
    }
  }
  return (
    <>
      <Title
        title="Community Clean Air Missions"
        desc="Contribute a completed action to your city’s shared daily count."
      />
      <div className="scenario-banner">
        <span className="tool-icon mint">
          <Icon name="users" />
        </span>
        <div>
          <strong>{cities[city].name} community</strong>
          <p>Self-reported actions · {day} · No household profile is shared.</p>
        </div>
      </div>
      <div className="three-col">
        {missions.map((m) => (
          <section className="card mission" key={m.id}>
            <span className="tool-icon lilac">
              <Icon name={m.icon} />
            </span>
            <h2>{m.name}</h2>
            <p>{m.description}</p>
            <strong className="mission-count">
              {counts ? (counts[m.id] ?? 0) : "—"}
            </strong>
            <small>
              {counts
                ? "reported completions today"
                : "Community totals unavailable"}
            </small>
            <button
              className={mine.includes(m.id) ? "secondary" : "primary"}
              disabled={!!pending || mine.includes(m.id)}
              onClick={() => void contribute(m.id)}
            >
              <Icon name="check" size={16} />
              {mine.includes(m.id)
                ? "Contributed today"
                : pending === m.id
                  ? "Saving…"
                  : "I completed this"}
            </button>
          </section>
        ))}
      </div>
      <p role="status">{message}</p>
    </>
  );
}
