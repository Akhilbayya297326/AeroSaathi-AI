"use client";
import { useState, type FormEvent } from "react";
import { clock, type Lang } from "../../lib/model";
import { copy, localTopic, topics, type Topic } from "../../lib/copilot";
import { Badge, Empty, Icon, Title } from "../ui";
import { useAir } from "../workspace";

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
