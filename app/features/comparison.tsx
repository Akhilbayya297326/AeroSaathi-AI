"use client";
import {
  money,
  factorSource,
  forecastSource,
  type Metrics,
} from "../../lib/model";
import { fmt } from "../../lib/format";

function metricRows(a: Metrics, b: Metrics) {
  return [
    ["Outdoor exposure proxy", fmt(a.exposure), fmt(b.exposure), "µg/m³·min"],
    ["Travel emissions", a.carbon.toFixed(2), b.carbon.toFixed(2), "kg CO₂e"],
    ["Estimated travel cost", money(a.cost), money(b.cost), "per day"],
    ["Outdoor time", fmt(a.minutes), fmt(b.minutes), "minutes"],
    ["Travel distance", a.km.toFixed(1), b.km.toFixed(1), "km"],
  ];
}
export function Compare({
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
            <th scope="col">Estimate</th>
            <th scope="col">{first}</th>
            <th scope="col">{second}</th>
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
export function Assumptions() {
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
