"use client";
import { useState } from "react";
import { cities, type Receipt } from "../../lib/model";
import { describe, fmt } from "../../lib/format";
import { Compare, Assumptions } from "./comparison";
import { Badge, Empty, Icon, Modal, Title } from "../ui";
import { useAir } from "../workspace";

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
