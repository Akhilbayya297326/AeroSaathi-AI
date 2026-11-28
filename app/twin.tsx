"use client";
import { useState } from "react";
import {
  clock,
  modeLabels,
  modes,
  money,
  type Activity,
  type Mode,
} from "../lib/model";
import { conflicts, propose, strategies, type Strategy } from "../lib/engine";
import { parseRoutine, validDraft } from "../lib/copilot";
import { activityIcon } from "./overview";
import { Badge, Empty, Icon, Modal, Title } from "./ui";
import { useAir } from "./workspace";
export const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const asTime = (v: number) =>
  String(Math.floor(v / 60)).padStart(2, "0") +
  ":" +
  String(v % 60).padStart(2, "0");
export const describe = (a: Activity) =>
  a.deferred
    ? "Deferred for today"
    : clock(a.start) +
      " · " +
      a.duration +
      " min · " +
      (a.combined
        ? "shared trip"
        : a.outside === 0
          ? "indoors"
          : a.outside + " min outside") +
      (a.mode !== "none" ? " · " + modeLabels[a.mode] : "");
export function ActivityEditor({
  initial,
  onClose,
}: {
  initial: Activity | null;
  onClose: () => void;
}) {
  const { home, setHome, setNotice } = useAir(),
    [draft, setDraft] = useState<Activity>(
      initial ?? {
        id: crypto.randomUUID(),
        title: "",
        person: home.members[0].id,
        start: 660,
        duration: 30,
        outside: 15,
        fixed: false,
        optional: false,
        indoorOption: false,
        mode: "none",
        distance: 0,
        place: "",
        after: "",
      },
    );
  const [error, setError] = useState(""),
    [sentence, setSentence] = useState(""),
    [processing, setProcessing] = useState(false),
    [message, setMessage] = useState("");
  const update = (p: Partial<Activity>) =>
    setDraft((a) => ({ ...a, ...p, combined: false, deferred: false }));
  async function extract() {
    if (!sentence.trim()) return;
    setProcessing(true);
    let result: { draft: unknown; provider: string };
    try {
      const r = await fetch("/api/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          task: "extract",
          text: sentence,
          lang: home.lang,
        }),
      });
      if (!r.ok) throw 0;
      result = await r.json();
    } catch {
      result = { draft: parseRoutine(sentence), provider: "Local rules" };
    }
    if (validDraft(result.draft)) {
      const { title, start, duration, outside, fixed } = result.draft;
      update({ title, start, duration, outside, fixed });
      setMessage(result.provider + " · Check each field before saving.");
    } else
      setMessage(
        "What time does the activity start, and how many minutes does it last?",
      );
    setProcessing(false);
  }
  return (
    <Modal title={initial ? "Edit activity" : "Add activity"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const a = { ...draft, title: draft.title.trim() };
          const list = initial
            ? home.activities.map((x) => (x.id === a.id ? a : x))
            : [...home.activities, a];
          const problem = conflicts(list, home.members);
          if (problem) {
            setError(problem);
            return;
          }
          setHome((h) => ({ ...h, activities: list }));
          setNotice("Activity saved to the household graph.");
          onClose();
        }}
      >
        {!initial && (
          <details className="explain">
            <summary>
              <Icon name="spark" size={16} />
              Describe a routine
            </summary>
            <label>
              One activity, start time and duration
              <textarea
                maxLength={950}
                value={sentence}
                placeholder="Walk in the park at 5 pm for 30 minutes"
                onChange={(e) => setSentence(e.target.value)}
              />
            </label>
            <small>
              Extraction sends this text to the configured provider. Omit
              identifying details.
            </small>
            <button
              className="secondary"
              type="button"
              disabled={processing || !sentence.trim()}
              onClick={extract}
            >
              {processing ? "Reading…" : "Create draft"}
            </button>
            <p role="status">{message}</p>
          </details>
        )}
        <label>
          Activity name
          <input
            autoFocus
            maxLength={80}
            required
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label>
            Household member
            <select
              value={draft.person}
              onChange={(e) => update({ person: e.target.value })}
            >
              {home.members.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start time (IST)
            <input
              type="time"
              required
              value={asTime(draft.start)}
              onChange={(e) => {
                const [h, m] = e.target.value.split(":").map(Number);
                if (Number.isFinite(h + m)) update({ start: h * 60 + m });
              }}
            />
          </label>
          <label>
            Duration (minutes)
            <input
              type="number"
              required
              min={1}
              max={1440}
              value={draft.duration}
              onChange={(e) => update({ duration: +e.target.value })}
            />
          </label>
          <label>
            Outdoors (minutes)
            <input
              type="number"
              required
              min={0}
              max={draft.duration}
              value={draft.outside}
              onChange={(e) => update({ outside: +e.target.value })}
            />
          </label>
          <label>
            Travel mode
            <select
              value={draft.mode}
              onChange={(e) =>
                update({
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
          <label>
            Travel distance (km)
            <input
              type="number"
              min={0}
              max={200}
              step=".1"
              disabled={draft.mode === "none"}
              value={draft.distance}
              onChange={(e) => update({ distance: +e.target.value })}
            />
          </label>
          <label>
            Destination
            <input
              maxLength={64}
              value={draft.place}
              onChange={(e) => update({ place: e.target.value })}
            />
          </label>
          <label>
            Must follow
            <select
              value={draft.after}
              onChange={(e) => update({ after: e.target.value })}
            >
              <option value="">No prerequisite</option>
              {home.activities
                .filter((x) => x.id !== draft.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.fixed}
            onChange={(e) => update({ fixed: e.target.checked })}
          />
          Fixed commitment
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.indoorOption}
            onChange={(e) => update({ indoorOption: e.target.checked })}
          />
          An indoor alternative is available
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.optional}
            onChange={(e) => update({ optional: e.target.checked })}
          />
          Optional activity, can shorten or defer
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="primary">Save activity</button>
          <button className="secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          {initial && (
            <button
              type="button"
              className="text-btn danger"
              onClick={() => {
                if (home.activities.some((a) => a.after === initial.id)) {
                  setError("Remove this activity’s dependent links first.");
                  return;
                }
                setHome((h) => ({
                  ...h,
                  activities: h.activities.filter((a) => a.id !== initial.id),
                }));
                onClose();
              }}
            >
              Remove activity
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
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
  const plan = propose(
    home.activities,
    home.members,
    forecast,
    home.budget,
    strategy,
    scope.all,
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
