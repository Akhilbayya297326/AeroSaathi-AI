"use client";
import { useState } from "react";
import {
  category,
  cities,
  clock,
  indiaHour,
  type Activity,
} from "../lib/model";
import { Badge, Icon, NetworkArt, Title, type IconName } from "./ui";
import { useAir, type View } from "./workspace";
export function activityIcon(a: Activity): IconName {
  return a.mode === "metro"
    ? "train"
    : a.mode === "bus"
      ? "bus"
      : a.mode === "car" || a.mode === "motorbike"
        ? "car"
        : a.mode === "walk"
          ? "walk"
          : a.outside
            ? "sun"
            : "book";
}
export function Outlook() {
  const { forecast } = useAir(),
    [metric, setMetric] = useState<"aqi" | "pm25">("aqi"),
    [focus, setFocus] = useState<number | null>(null);
  const current = forecast.source === "live" ? indiaHour() : 9,
    idx = focus ?? current,
    values = forecast.hours.map((h) => h[metric]);
  const cap = Math.max(
    metric === "aqi" ? 200 : 100,
    Math.ceil((Math.max(...values) + 5) / 50) * 50,
  );
  const x = (i: number) => 44 + (i * 470) / 23,
    y = (v: number) => 148 - (v * 124) / cap;
  const points = values.map((v, i) => [x(i), y(v)]);
  let path = "M" + points[0].join(" ");
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1],
      next = points[i],
      mid = (prev[0] + next[0]) / 2;
    path +=
      " C" +
      mid +
      " " +
      prev[1] +
      " " +
      mid +
      " " +
      next[1] +
      " " +
      next.join(" ");
  }
  return (
    <section className="card chart-card">
      <div className="section-head">
        <div>
          <span className="panel-caption">
            <Icon name="chart" size={15} /> AIR INTELLIGENCE
          </span>
          <h2>Pollution outlook</h2>
        </div>
        <div className="seg small">
          {(["aqi", "pm25"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={m === metric}
              onClick={() => setMetric(m)}
            >
              {m === "aqi" ? "AQI" : "PM2.5"}
            </button>
          ))}
        </div>
      </div>
      <div className="graph-read">
        <strong>{Math.round(values[idx])}</strong>
        <span>
          {metric === "aqi" ? "US AQI" : "µg/m³"} at {clock(idx * 60)}
        </span>
      </div>
      <svg
        viewBox="0 0 540 175"
        className="chart"
        role="img"
        aria-label={
          "Hourly " +
          (metric === "aqi" ? "US AQI" : "PM2.5") +
          " trend. Use the hour slider below to inspect each value."
        }
      >
        <defs>
          <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a99af4" stopOpacity=".45" />
            <stop offset="100%" stopColor="#b9abf9" stopOpacity=".03" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((t) => (
          <g key={t}>
            <line
              x1="44"
              x2="514"
              y1={y((cap * t) / 4)}
              y2={y((cap * t) / 4)}
              stroke="#dedde9"
              strokeDasharray="3 5"
            />
            <text x="31" y={y((cap * t) / 4) + 4} textAnchor="end">
              {Math.round((cap * t) / 4)}
            </text>
          </g>
        ))}
        <path d={path + " L514 148 L44 148 Z"} fill="url(#chart-fill)" />
        <path d={path} fill="none" stroke="#8066ce" strokeWidth="3" />
        <line
          x1={x(idx)}
          x2={x(idx)}
          y1="15"
          y2="148"
          stroke="#8f7bb5"
          strokeDasharray="3 4"
        />
        <circle
          cx={x(idx)}
          cy={y(values[idx])}
          r="5"
          stroke="#fff"
          strokeWidth="2.5"
          fill="#7053bd"
        />
        {[0, 4, 8, 12, 16, 20, 23].map((i) => (
          <text key={i} x={x(i)} y="169" textAnchor="middle">
            {i === 0
              ? "12a"
              : i < 12
                ? i + "a"
                : i === 12
                  ? "12p"
                  : i - 12 + "p"}
          </text>
        ))}
        {values.map((v, i) => (
          <rect
            key={i}
            x={x(i) - 10}
            y="4"
            width="20"
            height="144"
            fill="transparent"
            onPointerEnter={() => setFocus(i)}
            onClick={() => setFocus(i)}
          >
            <title>{clock(i * 60) + " · " + Math.round(v)}</title>
          </rect>
        ))}
      </svg>
      <div className="chart-foot">
        <span>
          <i className="legend-line" />
          {metric === "aqi" ? "US AQI" : "PM2.5"} forecast
        </span>
        <label>
          Explore hour{" "}
          <input
            type="range"
            aria-label="Forecast hour"
            min="0"
            max="23"
            value={idx}
            onChange={(e) => setFocus(+e.target.value)}
          />
        </label>
      </div>
    </section>
  );
}
export function Overview() {
  const { home, forecast, status, scope, nav, setDialog } = useAir(),
    hour = forecast.source === "live" ? indiaHour() : 9,
    reading = forecast.hours[hour],
    count = scope.all.size;
  const chronological = [...home.activities]
    .filter((a) => !a.deferred)
    .sort((a, b) => a.start - b.start);
  const date = new Date(forecast.day + "T12:00:00+05:30");
  return (
    <>
      <Title
        title="Household overview"
        desc="Your air outlook and household decisions for the day."
      >
        <span className="date-chip">
          <Icon name="calendar" size={16} />
          {date.toLocaleDateString("en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata",
          })}
        </span>
      </Title>
      <div className="overview-top">
        <section className="air-card">
          <div
            className="hero-art"
            role="img"
            aria-label="Illustration of India Gate and the Delhi Metro"
          />
          <div className="air-body">
            <div className="air-location">
              <Icon name="pin" size={14} />
              {cities[home.city].name.toUpperCase()}, INDIA
            </div>
            <h2>Air quality index</h2>
            <div className="air-number">{Math.round(reading.aqi)}</div>
            <span className={"air-badge " + (reading.aqi <= 100 ? "mild" : "")}>
              <i />
              {category(reading.aqi)}
            </span>
            <div className="particulates">
              <span>
                PM2.5 <b>{Math.round(reading.pm25)}</b>
              </span>
              <em />{" "}
              <span>
                PM10 <b>{Math.round(reading.pm10)}</b>
              </span>
              <small>µg/m³</small>
            </div>
          </div>
          <button className="air-source" onClick={() => setDialog("data")}>
            <Icon name="info" size={13} /> {status} · US AQI
          </button>
        </section>
        <section className="twin-card">
          <NetworkArt />
          <div className="twin-top">
            <span className="outline-icon">
              <Icon name="network" size={22} />
            </span>
            <span className="twin-label">DECISION INTELLIGENCE</span>
          </div>
          <h2>
            Clean Air <br />
            Decision Twin
          </h2>
          <p>
            {count
              ? count +
                " " +
                (count === 1 ? "activity needs" : "activities need") +
                " a closer look in today’s forecast."
              : "Your household routine is aligned with this forecast."}
          </p>
          <button className="light-btn" onClick={() => nav("Decision Twin")}>
            <Icon name="tree" size={16} />
            Review my plan
          </button>
        </section>
      </div>
      <div className="overview-mid">
        <Outlook />
        <section className="card routine-card">
          <div className="section-head">
            <div>
              <span className="panel-caption teal">
                <Icon name="calendar" size={15} /> HOUSEHOLD PLANNER
              </span>
              <h2>Today’s routine</h2>
            </div>
            <button className="text-btn" onClick={() => nav("Decision Twin")}>
              View all
            </button>
          </div>
          <div className="routine-list">
            {chronological.slice(0, 4).map((a) => (
              <div className="routine-row" key={a.id}>
                <span
                  className={
                    "routine-icon " + (scope.all.has(a.id) ? "peach" : "")
                  }
                >
                  <Icon name={activityIcon(a)} />
                </span>
                <div>
                  <strong>{a.title}</strong>
                  <small>
                    {home.members.find((p) => p.id === a.person)?.name}{" "}
                    <span>·</span> {clock(a.start)}
                  </small>
                </div>
                {scope.all.has(a.id) ? (
                  <Badge tone="amber">Review</Badge>
                ) : a.fixed ? (
                  <span className="fixed">
                    <Icon name="lock" size={12} /> Fixed
                  </span>
                ) : null}
              </div>
            ))}
            {!chronological.length && (
              <p>Add an activity in Decision Twin to start your routine.</p>
            )}
          </div>
        </section>
      </div>
      <section className="tool-section">
        <h2>Explore your workspace</h2>
        <div className="tool-grid">
          {(
            [
              ["What-If Studio", "Compare two routines", "sliders", "lilac"],
              [
                "Home Air Detective",
                "Find indoor pollution sources",
                "scan",
                "mint",
              ],
              [
                "Community Missions",
                "Take part in a local action",
                "users",
                "peach",
              ],
            ] as [View, string, IconName, string][]
          ).map(([name, detail, icon, tone]) => (
            <button key={name} onClick={() => nav(name)}>
              <span className={"tool-icon " + tone}>
                <Icon name={icon} size={22} />
              </span>
              <span>
                <strong>{name}</strong>
                <small>{detail}</small>
              </span>
              <Icon name="next" size={15} />
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
