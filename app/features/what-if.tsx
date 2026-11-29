"use client";
import { useState } from "react";
import { modeLabels, modes, type Activity, type Mode } from "../../lib/model";
import { conflicts, totals, type Plan } from "../../lib/engine";
import { Compare, Assumptions } from "./comparison";
import { Empty, Icon, Title } from "../ui";
import { useAir } from "../workspace";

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
              if (Number.isFinite(h + m)) patch({ start: h * 60 + m });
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
  const firstSchedule = replace(a);
  const secondSchedule = replace(b);
  const firstIssue = conflicts(firstSchedule, home.members);
  const secondIssue = conflicts(secondSchedule, home.members);
  const am = firstIssue ? null : totals(firstSchedule, forecast);
  const bm = secondIssue ? null : totals(secondSchedule, forecast);
  const om = totals(home.activities, forecast);
  const owner = home.members.find((p) => p.id === b.person)!;
  const changed =
    original.mode !== b.mode ||
    original.distance !== b.distance ||
    original.start !== b.start ||
    original.outside !== b.outside ||
    Boolean(original.deferred) !== Boolean(b.deferred) ||
    Boolean(original.combined) !== Boolean(b.combined);
  const issue =
    secondIssue ||
    (original.fixed && changed
      ? "This commitment is fixed. Edit the commitment explicitly to change it."
      : "") ||
    (!owner.transit && ["metro", "bus"].includes(b.mode)
      ? "Public transport is unavailable for this member."
      : "") ||
    (bm && bm.cost > Math.max(home.budget, om.cost) + 0.001
      ? "This alternative exceeds the household travel budget."
      : "");
  function apply() {
    if (issue || !bm || !changed) return;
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
        {am && bm && (
          <Compare a={am} b={bm} first="Scenario A" second="Scenario B" />
        )}
        {firstIssue && <p role="status">Scenario A · {firstIssue}</p>}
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
