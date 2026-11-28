"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  cities,
  clock,
  factorSource,
  forecastSource,
  indiaDay,
  modeLabels,
  modes,
  money,
  type Activity,
  type Lang,
  type Metrics,
  type Mode,
  type Receipt,
} from "../lib/model";
import { conflicts, totals, type Plan } from "../lib/engine";
import { copy, localTopic, topics, type Topic } from "../lib/copilot";
import { indoorAdvice, initialIndoor, type IndoorInput } from "../lib/indoor";
import { missions } from "../lib/missions";
import { Badge, Empty, Icon, Modal, Title } from "./ui";
import { describe, fmt } from "./twin";
import { readLocal, useAir, writeLocal } from "./workspace";
function metricRows(a: Metrics, b: Metrics) {
  return [
    ["Outdoor exposure proxy", fmt(a.exposure), fmt(b.exposure), "µg/m³·min"],
    ["Travel emissions", a.carbon.toFixed(2), b.carbon.toFixed(2), "kg CO₂e"],
    ["Estimated travel cost", money(a.cost), money(b.cost), "per day"],
    ["Outdoor time", fmt(a.minutes), fmt(b.minutes), "minutes"],
    ["Travel distance", a.km.toFixed(1), b.km.toFixed(1), "km"],
  ];
}
function Compare({
  a,
  b,
  first = "Original",
  second = "Alternative",
}: {
  a: Metrics;
  b: Metrics;
  first?: string;
  second?: string;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Estimate</th>
            <th>{first}</th>
            <th>{second}</th>
          </tr>
        </thead>
        <tbody>
          {metricRows(a, b).map(([title, one, two, unit]) => (
            <tr key={title}>
              <th scope="row">
                {title}
                <small>{unit}</small>
              </th>
              <td>{one}</td>
              <td>{two}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Assumptions() {
  return (
    <details className="explain">
      <summary>Assumptions, evidence & limitations</summary>
      <p>
        Outdoor proxy = sum of hourly PM2.5 × outdoor minutes. Outdoor time is
        spread uniformly over each activity. Indoor minutes contribute zero to
        this outdoor-only proxy. Personal dose and indoor concentrations are
        unknown.
      </p>
      <p>
        India 2023 illustrative lifecycle factors in kg CO₂e per passenger-km
        are car 0.162, motorbike 0.065, bus 0.046 and metro 0.024. Walking has
        zero modeled vehicle emissions. CO₂e savings do not predict local AQI.
        Fares are scenario assumptions of ₹10, ₹4, ₹2 and ₹3 per km
        respectively. Deferred trips may still occur another day.
      </p>
      <p>
        <a href={factorSource} target="_blank" rel="noreferrer">
          ITF/OECD India transport study, p. 34
        </a>{" "}
        ·{" "}
        <a href={forecastSource} target="_blank" rel="noreferrer">
          Open-Meteo CAMS documentation
        </a>
      </p>
    </details>
  );
}
function ScenarioForm({
  a,
  set,
  heading,
}: {
  a: Activity;
  set: (a: Activity) => void;
  heading: string;
}) {
  const patch = (p: Partial<Activity>) =>
    set({ ...a, ...p, deferred: false, combined: false });
  return (
    <fieldset className="scenario-form">
      <legend>{heading}</legend>
      <label>
        Travel mode
        <select
          value={a.mode}
          onChange={(e) =>
            patch({
              mode: e.target.value as Mode,
              ...(e.target.value === "none" ? { distance: 0 } : {}),
            })
          }
        >
          {modes.map((m) => (
            <option key={m} value={m}>
              {modeLabels[m]}
            </option>
          ))}
        </select>
      </label>
      <div className="form-grid">
        <label>
          Distance (km)
          <input
            type="number"
            min="0"
            max="200"
            step="0.1"
            disabled={a.mode === "none"}
            value={a.distance}
            onChange={(e) =>
              patch({ distance: Math.max(0, Math.min(200, +e.target.value)) })
            }
          />
        </label>
        <label>
          Start (IST)
          <input
            type="time"
            value={
              String(Math.floor(a.start / 60)).padStart(2, "0") +
              ":" +
              String(a.start % 60).padStart(2, "0")
            }
            onChange={(e) => {
              const [h, m] = e.target.value.split(":").map(Number);
              if (Number.isFinite(h + m))
                patch({ start: Math.min(1440 - a.duration, h * 60 + m) });
            }}
          />
        </label>
      </div>
      <label>
        Minutes outdoors <strong>{a.outside}</strong>
        <input
          type="range"
          min="0"
          max={a.duration}
          value={a.outside}
          onChange={(e) => patch({ outside: +e.target.value })}
        />
      </label>
    </fieldset>
  );
}
function Simulation({ original }: { original: Activity }) {
  const { home, forecast, accept } = useAir(),
    [a, A] = useState(original),
    [b, B] = useState({
      ...original,
      ...(original.mode === "car"
        ? { mode: "metro" as Mode }
        : original.indoorOption
          ? { outside: 0, distance: 0, mode: "none" as Mode }
          : { outside: Math.floor(original.outside / 2) }),
    });
  const replace = (alt: Activity) =>
    home.activities.map((x) => (x.id === alt.id ? alt : x));
  const am = totals(replace(a), forecast),
    bm = totals(replace(b), forecast),
    om = totals(home.activities, forecast);
  const owner = home.members.find((p) => p.id === b.person)!;
  const issue =
    conflicts(replace(b), home.members) ||
    (original.fixed && JSON.stringify(original) !== JSON.stringify(b)
      ? "This commitment is fixed. Edit the commitment explicitly to change it."
      : "") ||
    (!owner.transit && ["metro", "bus"].includes(b.mode)
      ? "Public transport is unavailable for this member."
      : "") ||
    (bm.cost > Math.max(home.budget, om.cost) + 0.001
      ? "This alternative exceeds the household travel budget."
      : "");
  const changed = JSON.stringify(original) !== JSON.stringify(b);
  function apply() {
    if (issue || !changed) return;
    const p: Plan = {
      name: "Balanced",
      activities: replace(b),
      changes: [
        {
          id: b.id,
          title: b.title,
          kind: "What-if alternative",
          before: original,
          after: b,
        },
      ],
      before: om,
      chosen: bm,
      notes: [],
      effort: 0,
    };
    accept(p);
  }
  return (
    <>
      <div className="two-col">
        <ScenarioForm heading="Scenario A" a={a} set={A} />
        <ScenarioForm heading="Scenario B" a={b} set={B} />
      </div>
      <div className="card">
        <span className="panel-caption">
          <Icon name="chart" size={15} /> WHOLE-DAY COMPARISON
        </span>
        <h2>Estimated consequences</h2>
        <Compare a={am} b={bm} first="Scenario A" second="Scenario B" />
        <Assumptions />
        {issue && <p className="notice-box">{issue}</p>}
        <button
          className="primary"
          disabled={!!issue || !changed}
          onClick={apply}
        >
          <Icon name="check" size={16} />
          Apply B to my routine
        </button>
        <p className="muted">The receipt compares B with your saved routine.</p>
      </div>
    </>
  );
}
export function WhatIf() {
  const { home, nav } = useAir(),
    [id, setId] = useState(
      home.activities.find((a) => a.mode === "car")?.id ??
        home.activities[0]?.id,
    ),
    a = home.activities.find((x) => x.id === id);
  return (
    <>
      <Title
        title="What-If Impact Studio"
        desc="Change one commitment in two versions of your day and compare the household totals."
      />
      {a ? (
        <>
          <label className="picker">
            Activity to explore
            <select value={id} onChange={(e) => setId(e.target.value)}>
              {home.activities.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
          </label>
          <Simulation key={a.id} original={a} />
        </>
      ) : (
        <Empty
          icon="lab"
          title="Choose a starting routine"
          text="Add an activity to compare two versions of your day."
        >
          <button className="primary" onClick={() => nav("Decision Twin")}>
            Open Decision Twin
          </button>
        </Empty>
      )}
    </>
  );
}
export function Detective() {
  const { forecast } = useAir(),
    [applied, setApplied] = useState<IndoorInput | null>(() => {
      const f = readLocal<IndoorInput | null>("aero-indoor", null);
      return f && typeof f.fuel === "string" ? f : null;
    }),
    [form, setForm] = useState<IndoorInput>(applied ?? initialIndoor);
  const advice = applied
    ? indoorAdvice(applied, Math.max(...forecast.hours.map((h) => h.aqi)))
    : [];
  return (
    <>
      <Title
        title="Home Air Detective"
        desc="Identify likely indoor pollution sources and choose practical changes within your budget."
      />
      <div className="detail-grid">
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ ...form });
            writeLocal("aero-indoor", form);
          }}
        >
          <span className="panel-caption teal">
            <Icon name="home" size={15} /> ROOM ASSESSMENT
          </span>
          <h2>Your household setup</h2>
          <label>
            Cooking fuel
            <select
              value={form.fuel}
              onChange={(e) => setForm({ ...form, fuel: e.target.value })}
            >
              {["Gas", "Electric", "Wood or charcoal", "No indoor cooking"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Available budget (₹)
            <input
              required
              type="number"
              min="0"
              max="100000"
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: +e.target.value })}
            />
          </label>
          {(
            [
              ["exhaust", "Cooking hood vents outdoors"],
              ["smoke", "Someone smokes indoors"],
              ["incense", "Incense or candles are burned"],
              ["sweeping", "Rooms are usually dry-swept"],
              ["windows", "Windows can be opened"],
            ] as const
          ).map(([key, title]) => (
            <label className="check check-row" key={key}>
              <input
                type="checkbox"
                checked={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
              />
              {title}
            </label>
          ))}
          <button className="primary">
            <Icon name="scan" />
            Assess my home
          </button>
        </form>
        <section className="card">
          <span className="panel-caption">
            <Icon name="leaf" size={15} /> SOURCE CONTROL
          </span>
          <h2>Prioritized actions</h2>
          {applied ? (
            advice.map((a, i) => (
              <div key={a.title} className="advice">
                <span className="step">{i + 1}</span>
                <div>
                  <Badge tone="mint">{a.cost}</Badge>
                  <h3>{a.title}</h3>
                  <p>{a.text}</p>
                  <a href={a.source} target="_blank" rel="noreferrer">
                    {a.source.includes("who.int")
                      ? "WHO guidance"
                      : "EPA guidance"}{" "}
                    <Icon name="external" size={13} />
                  </a>
                </div>
              </div>
            ))
          ) : (
            <Empty
              icon="scan"
              title="Start with your room"
              text="Complete the assessment to see a list of source-control actions."
            />
          )}
          <p className="fineprint">
            A questionnaire can identify possible sources. Measuring indoor air
            quality requires sensors.
          </p>
        </section>
      </div>
    </>
  );
}
function ReceiptView({ r, onClose }: { r: Receipt; onClose: () => void }) {
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "aerosaathi-receipt-" + r.id.slice(0, 8) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Modal title="Environmental impact receipt" onClose={onClose}>
      <div className="receipt">
        <Badge tone={r.done ? "mint" : "lilac"}>
          {r.done ? "Completed" : "Accepted · pending completion"}
        </Badge>
        <h3>{r.plan} plan</h3>
        <p>
          {cities[r.city].name} · {r.day} ·{" "}
          {r.source === "live"
            ? "CAMS forecast"
            : r.source === "scenario"
              ? "Simulated smog"
              : "Illustrative forecast"}
        </p>
        <small>
          Accepted{" "}
          {new Date(r.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
          IST · Forecast reference{" "}
          {new Date(r.fetched).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}{" "}
          IST
        </small>
        <Compare a={r.before} b={r.chosen} />
        <h3>Estimated difference</h3>
        <p>
          {fmt(r.before.exposure - r.chosen.exposure)} µg/m³·min exposure and{" "}
          {(r.before.carbon - r.chosen.carbon).toFixed(2)} kg CO₂e avoided
          relative to the original routine. Negative values indicate an
          increase.
        </p>
        {r.evidence.map((p, i) => (
          <div className="receipt-change" key={p.before.id}>
            <strong>{r.changes[i]}</strong>
            <p>
              {describe(p.before)} → {describe(p.after)}
            </p>
          </div>
        ))}
        <Assumptions />
        <small>Receipt {r.id}</small>
      </div>
      <div className="actions">
        <button className="primary" onClick={download}>
          <Icon name="download" />
          Export calculations
        </button>
        <button className="secondary" onClick={() => window.print()}>
          <Icon name="print" />
          Print receipt
        </button>
      </div>
    </Modal>
  );
}
export function Ledger() {
  const { home, setHome, nav, setNotice } = useAir(),
    [active, setActive] = useState<string | null>(null),
    done = home.receipts.filter((r) => r.done),
    selected = home.receipts.find((r) => r.id === active);
  return (
    <>
      <Title
        title="Impact Ledger"
        desc="Trace each decision from an approved plan to a completed household action."
      />
      <div className="three-col">
        {[
          ["Completed plans", String(done.length), "self-reported"],
          [
            "Exposure proxy avoided",
            fmt(
              done.reduce(
                (s, r) => s + r.before.exposure - r.chosen.exposure,
                0,
              ),
            ),
            "µg/m³·min estimated",
          ],
          [
            "Travel emissions avoided",
            done
              .reduce((s, r) => s + r.before.carbon - r.chosen.carbon, 0)
              .toFixed(2),
            "kg CO₂e estimated",
          ],
        ].map(([title, value, unit]) => (
          <div className="card stat-card" key={title}>
            <small>{title}</small>
            <strong>{value}</strong>
            <small>{unit}</small>
          </div>
        ))}
      </div>
      <section className="card">
        <span className="panel-caption">
          <Icon name="receipt" size={15} /> HOUSEHOLD RECORD
        </span>
        <h2>Impact receipts</h2>
        {!home.receipts.length ? (
          <Empty
            icon="receipt"
            title="Your first receipt starts with a decision"
            text="Accept a plan in Decision Twin to save its evidence, assumptions and impact estimates."
          >
            <button className="primary" onClick={() => nav("Decision Twin")}>
              Review my plan
            </button>
          </Empty>
        ) : (
          home.receipts.map((r) => (
            <div className="ledger-row" key={r.id}>
              <span className="tool-icon lilac">
                <Icon name="receipt" />
              </span>
              <div>
                <strong>{r.plan} plan</strong>
                <small>
                  {r.day} · {r.changes.length}{" "}
                  {r.changes.length === 1 ? "change" : "changes"} · {r.source}
                </small>
              </div>
              <Badge tone={r.done ? "mint" : "amber"}>
                {r.done ? "Completed" : "Accepted"}
              </Badge>
              <button className="secondary" onClick={() => setActive(r.id)}>
                View receipt
              </button>
              {!r.done && (
                <button
                  className="text-btn"
                  onClick={() => {
                    setHome((h) => ({
                      ...h,
                      receipts: h.receipts.map((x) =>
                        x.id === r.id ? { ...x, done: true } : x,
                      ),
                    }));
                    setNotice("Completed plan added to your totals.");
                  }}
                >
                  Mark complete
                </button>
              )}
            </div>
          ))
        )}
      </section>
      {selected && <ReceiptView r={selected} onClose={() => setActive(null)} />}
    </>
  );
}
export function Missions() {
  const { home } = useAir(),
    city = home.city,
    day = indiaDay(),
    key = "aero-missions-" + city + "-" + day;
  const [counts, setCounts] = useState<Record<string, number> | null>(null),
    [mine, setMine] = useState<string[]>(() => readLocal<string[]>(key, [])),
    [pending, setPending] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/missions?city=" + city, { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw 0;
          const data = (await r.json()) as { totals: Record<string, number> };
          if (alive) setCounts(data.totals);
        })
        .catch(() => {
          if (alive) setCounts(null);
        });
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
        if (!writeLocal("aero-mission-token", token)) throw 0;
      }
      const r = await fetch("/api/missions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ city, mission: id, token }),
      });
      if (!r.ok) throw 0;
      const next = [...new Set([...readLocal<string[]>(key, []), id])];
      writeLocal(key, next);
      setMine(next);
      setMessage("Your completion was recorded.");
      const c = await fetch("/api/missions?city=" + city, {
        cache: "no-store",
      });
      setCounts(
        c.ok
          ? ((await c.json()) as { totals: Record<string, number> }).totals
          : null,
      );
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
type Chat = { q: string; parts: string[]; provider: string; lang: Lang };
export function Copilot() {
  const { home, setHome, forecast, scope } = useAir(),
    [q, Q] = useState(""),
    [busy, B] = useState(false),
    [history, H] = useState<Chat[]>([]);
  async function send(question: string) {
    if (!question.trim() || busy) return;
    B(true);
    Q("");
    const lang = home.lang;
    let topic = localTopic(question),
      secondary: Topic | undefined,
      provider = "Local rules";
    try {
      const r = await fetch("/api/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: question, task: "explain", lang }),
      });
      if (r.ok) {
        const v = (await r.json()) as {
          topic: Topic;
          secondary: Topic;
          provider: string;
        };
        if (topics.includes(v.topic)) {
          topic = v.topic;
          secondary = topics.includes(v.secondary) ? v.secondary : undefined;
          provider = v.provider;
        }
      }
    } catch {
      /* Offline explanations use the same reviewed text. */
    }
    const parts = [copy[lang][topic]];
    if (secondary && secondary !== topic) parts.push(copy[lang][secondary]);
    if (topic === "forecast") {
      const min = forecast.hours.reduce(
        (best, h, i, all) => (h.pm25 < all[best].pm25 ? i : best),
        0,
      );
      parts.push(
        {
          English: "Lowest modeled PM2.5",
          हिन्दी: "न्यूनतम अनुमानित PM2.5",
          తెలుగు: "అత్యల్ప అంచనా PM2.5",
        }[lang] +
          " · " +
          clock(min * 60) +
          " · " +
          forecast.hours[min].pm25 +
          " µg/m³ (" +
          forecast.source +
          ").",
      );
    }
    if (topic === "plan" || topic === "constraints")
      parts.push(
        {
          English: "Activities for review",
          हिन्दी: "समीक्षा के लिए गतिविधियाँ",
          తెలుగు: "సమీక్షించాల్సిన పనులు",
        }[lang] +
          " · " +
          scope.all.size +
          " / " +
          home.activities.length +
          ".",
      );
    H((h) => [...h.slice(-11), { q: question, parts, provider, lang }]);
    B(false);
  }
  return (
    <>
      <Title
        title="Air Copilot"
        desc="Ask about your forecast, planning constraints, impact estimates or indoor air."
      />
      <section className="card copilot">
        <div className="section-head">
          <span className="panel-caption">
            <Icon name="spark" size={16} /> HOUSEHOLD ASSISTANT
          </span>
          <label className="inline-label">
            Answer language
            <select
              value={home.lang}
              onChange={(e) =>
                setHome((h) => ({ ...h, lang: e.target.value as Lang }))
              }
            >
              {Object.keys(copy).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        </div>
        {!history.length && (
          <Empty
            icon="spark"
            title="What would you like to understand?"
            text="Choose a question or ask your own."
          />
        )}
        <div className="chat-log" aria-live="polite">
          {history.map((item, i) => (
            <article key={i}>
              <strong>{item.q}</strong>
              <div
                lang={
                  item.lang === "हिन्दी"
                    ? "hi"
                    : item.lang === "తెలుగు"
                      ? "te"
                      : "en"
                }
              >
                {item.parts.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              <Badge tone="lilac">{item.provider}</Badge>
            </article>
          ))}
        </div>
        <div className="actions">
          {[
            "Why did my plan change?",
            "When is pollution lowest?",
            "How is exposure estimated?",
          ].map((s) => (
            <button
              className="secondary"
              key={s}
              disabled={busy}
              onClick={() => void send(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void send(q);
          }}
        >
          <label>
            Your question
            <textarea
              required
              value={q}
              maxLength={950}
              onChange={(e) => Q(e.target.value)}
              placeholder="Ask about your household plan…"
            />
          </label>
          <button className="primary" disabled={busy || !q.trim()}>
            <Icon name="send" size={16} />
            {busy ? "Thinking…" : "Ask copilot"}
          </button>
        </form>
        <p className="fineprint">
          Only your question and selected language are sent to the configured
          provider. Reviewed explanations and local calculations supply the
          answer. For health decisions, follow local public advisories.
        </p>
      </section>
    </>
  );
}
