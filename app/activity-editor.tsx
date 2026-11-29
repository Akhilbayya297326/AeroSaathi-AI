"use client";
import { useState } from "react";
import { modeLabels, modes, type Activity, type Mode } from "../lib/model";
import { conflicts } from "../lib/engine";
import { parseRoutine, validDraft } from "../lib/copilot";
import { Icon, Modal } from "./ui";
import { useAir } from "./workspace";
const asTime = (v: number) =>
  String(Math.floor(v / 60)).padStart(2, "0") +
  ":" +
  String(v % 60).padStart(2, "0");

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
      if (!r.ok) throw new Error("Copilot unavailable");
      const body: unknown = await r.json();
      if (
        !body ||
        typeof body !== "object" ||
        !("draft" in body) ||
        !("provider" in body) ||
        typeof body.provider !== "string"
      )
        throw new Error("Unexpected copilot response");
      result = { draft: body.draft, provider: body.provider };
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
