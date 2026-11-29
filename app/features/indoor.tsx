"use client";
import { useState } from "react";
import {
  indoorAdvice,
  initialIndoor,
  type IndoorInput,
} from "../../lib/indoor";
import { Badge, Empty, Icon, Title } from "../ui";
import { readLocal, writeLocal, useAir } from "../workspace";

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
