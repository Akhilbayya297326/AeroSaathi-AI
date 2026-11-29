"use client";
import { useMemo, useState } from "react";
import { clock, money, type Activity } from "../lib/model";
import { propose, strategies, type Strategy } from "../lib/engine";
import { describe, fmt } from "../lib/format";
import { activityIcon } from "./overview";
import { ActivityEditor } from "./activity-editor";
import { Badge, Empty, Icon, Title } from "./ui";
import { useAir } from "./workspace";

export function Decision() {
  const { home, forecast, scope, simulate, sample, accept, setDialog } =
      useAir(),
    [strategy, setStrategy] = useState<Strategy>("Balanced"),
    [editor, setEditor] = useState<Activity | null | false>(false),
    [rejected, setRejected] = useState("");
  const signature = JSON.stringify([
    home.activities,
    home.members,
    home.budget,
    forecast,
    strategy,
  ]);
  const plan = useMemo(
    () =>
      propose(
        home.activities,
        home.members,
        forecast,
        home.budget,
        strategy,
        scope.all,
      ),
    [home.activities, home.members, forecast, home.budget, strategy, scope.all],
  );
  const ordered = [...home.activities].sort((a, b) => a.start - b.start);
  return (
    <>
      <Title
        title="Clean Air Decision Twin"
        desc="Review how changing air conditions affect the people and commitments in your day."
      >
        <button className="primary" onClick={() => setEditor(null)}>
          <Icon name="plus" size={16} />
          Add activity
        </button>
      </Title>
      <div className="scenario-banner">
        <span className="tool-icon lilac">
          <Icon name="fog" size={24} />
        </span>
        <div>
          <strong>
            {forecast.source === "scenario"
              ? "Noon smog simulation is active"
              : "Test a change in the forecast"}
          </strong>
          <p>
            {forecast.source === "scenario"
              ? scope.direct.size +
                " direct changes · " +
                scope.all.size +
                " activities in the dependency chain."
              : "Simulate a noon pollution spike and trace the affected commitments."}
          </p>
        </div>
        <button
          className="secondary"
          onClick={forecast.source === "scenario" ? sample : simulate}
        >
          {forecast.source === "scenario" ? "Reset to sample" : "Simulate smog"}
        </button>
      </div>
      <div className="detail-grid">
        <section className="card">
          <span className="panel-caption">
            <Icon name="network" size={15} /> ACTIVITY GRAPH
          </span>
          <div className="section-head">
            <h2>Household commitments</h2>
            <button className="text-btn" onClick={() => setDialog("household")}>
              Profiles
            </button>
          </div>
          <div className="timeline">
            {ordered.map((a) => (
              <button key={a.id} className="node" onClick={() => setEditor(a)}>
                <span
                  className={
                    "routine-icon " + (scope.all.has(a.id) ? "peach" : "")
                  }
                >
                  <Icon name={activityIcon(a)} />
                </span>
                <span className="node-content">
                  <small>
                    {clock(a.start)} ·{" "}
                    {home.members.find((p) => p.id === a.person)?.name}
                  </small>
                  <strong>{a.title}</strong>
                  <span>
                    {a.deferred
                      ? "Deferred"
                      : a.fixed
                        ? "Fixed commitment"
                        : "Flexible"}
                    {scope.all.has(a.id) ? " · Review" : ""}
                  </span>
                  {a.after && (
                    <small className="dep">
                      <Icon name="fork" size={13} />
                      After {ordered.find((p) => p.id === a.after)?.title}
                    </small>
                  )}
                </span>
                <Icon name="edit" size={14} />
              </button>
            ))}
          </div>
          {!ordered.length && (
            <Empty
              icon="calendar"
              title="Your day is open"
              text="Add your first household commitment to start the Twin."
            />
          )}
        </section>
        <section className="card">
          <span className="panel-caption">
            <Icon name="sliders" size={15} /> DECISION ENGINE
          </span>
          <h2>Review alternatives</h2>
          <label>
            Planning priority
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as Strategy)}
            >
              {strategies.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {rejected === signature ? (
            <Empty
              icon="check"
              title="Suggestions dismissed"
              text="Your original routine is in place."
            >
              <button className="secondary" onClick={() => setRejected("")}>
                Review again
              </button>
            </Empty>
          ) : plan.changes.length ? (
            <>
              <div className="changes">
                {plan.changes.map((c) => (
                  <div key={c.id}>
                    <Badge tone="lilac">{c.kind}</Badge>
                    <h3>{c.title}</h3>
                    <small>Original</small>
                    <p>{describe(c.before)}</p>
                    <small>Proposed</small>
                    <p>{describe(c.after)}</p>
                  </div>
                ))}
              </div>
              <div className="metrics-strip">
                <div>
                  <small>Exposure proxy</small>
                  <strong>
                    {fmt(plan.before.exposure - plan.chosen.exposure)}
                  </strong>
                  <small>µg/m³·min avoided</small>
                </div>
                <div>
                  <small>Travel cost</small>
                  <strong>{money(plan.chosen.cost)}</strong>
                  <small>from {money(plan.before.cost)}</small>
                </div>
              </div>
              <p className="muted">
                Transport estimate {plan.before.carbon.toFixed(2)} →{" "}
                {plan.chosen.carbon.toFixed(2)} kg CO₂e.
              </p>
              <div className="actions">
                <button className="primary" onClick={() => accept(plan)}>
                  <Icon name="check" />
                  Accept plan
                </button>
                <button
                  className="secondary"
                  onClick={() => setRejected(signature)}
                >
                  Keep original
                </button>
              </div>
            </>
          ) : (
            <Empty
              icon="shield"
              title="Keep the current routine"
              text="The engine found no beneficial feasible change under these constraints."
            />
          )}
          <details className="explain">
            <summary>Why this plan?</summary>
            <p>
              Feasible options are ranked on estimated outdoor exposure,
              passenger travel emissions, illustrative fares and effort. A
              sensitive profile increases exposure priority. Fixed commitments
              keep their original schedule.
            </p>
            {plan.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
            <p>
              Daily travel budget {money(home.budget)}. Shifts are limited to
              two hours. Transit changes assume the route can be made in the
              scheduled time. Confirm local service before accepting.
            </p>
          </details>
        </section>
      </div>
      {editor !== false && (
        <ActivityEditor initial={editor} onClose={() => setEditor(false)} />
      )}
    </>
  );
}
