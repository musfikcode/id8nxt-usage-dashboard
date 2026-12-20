import { useEffect, useMemo, useState } from "react";
import type { DayPoint, ServiceBreakdown, Summary } from "../shared/types.js";

const fmtInt = (n: number) => n.toLocaleString("en-US");
const fmtCompact = (n: number) =>
  Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const fmtUsd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/** Hand-rolled SVG chart: no chart library needed for two series. */
function Chart({ points }: { points: DayPoint[] }) {
  const [metric, setMetric] = useState<"requests" | "costUsd" | "errorRatePct">("requests");
  const W = 880;
  const H = 260;
  const PAD = { top: 16, right: 16, bottom: 28, left: 56 };

  const { path, area, max, ticks } = useMemo(() => {
    const values = points.map((p) => p[metric]);
    const maxV = Math.max(...values, 1) * 1.1;
    const x = (i: number) => PAD.left + (i / Math.max(points.length - 1, 1)) * (W - PAD.left - PAD.right);
    const y = (v: number) => H - PAD.bottom - (v / maxV) * (H - PAD.top - PAD.bottom);
    const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p[metric]).toFixed(1)}`).join(" ");
    const areaPath = `${line} L${x(points.length - 1).toFixed(1)},${H - PAD.bottom} L${x(0).toFixed(1)},${H - PAD.bottom} Z`;
    const tickVals = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: maxV * f, y: y(maxV * f) }));
    return { path: line, area: areaPath, max: maxV, ticks: tickVals };
  }, [points, metric]);

  const formatTick = (v: number) =>
    metric === "requests" ? fmtCompact(v) : metric === "costUsd" ? fmtUsd(v) : `${v.toFixed(2)}%`;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Daily trend</h2>
        <div className="segmented" role="tablist" aria-label="Chart metric">
          {(
            [
              ["requests", "Requests"],
              ["errorRatePct", "Error rate"],
              ["costUsd", "Cost"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} className={metric === key ? "active" : ""} onClick={() => setMetric(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${metric} over 30 days, peak ${formatTick(max)}`}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y} className="grid" />
            <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" className="axis">
              {formatTick(t.v)}
            </text>
          </g>
        ))}
        <path d={area} className="area" />
        <path d={path} className="line" fill="none" />
        {points.map((p, i) =>
          i % 5 === 0 || i === points.length - 1 ? (
            <text
              key={p.date}
              x={PAD.left + (i / Math.max(points.length - 1, 1)) * (W - PAD.left - PAD.right)}
              y={H - 8}
              textAnchor="middle"
              className="axis"
            >
              {p.date.slice(5)}
            </text>
          ) : null,
        )}
      </svg>
    </section>
  );
}

export default function App() {
  const [services, setServices] = useState<string[]>([]);
  const [service, setService] = useState("all");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [points, setPoints] = useState<DayPoint[]>([]);
  const [rows, setRows] = useState<ServiceBreakdown[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => setServices(d.services))
      .catch(() => setError("Could not reach the API. Is the server running?"));
    fetch("/api/breakdown")
      .then((r) => r.json())
      .then((d) => setRows(d.services))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = `?service=${encodeURIComponent(service)}`;
    fetch(`/api/summary${q}`).then((r) => r.json()).then(setSummary).catch(() => setError("Could not load summary."));
    fetch(`/api/timeseries${q}`).then((r) => r.json()).then((d) => setPoints(d.points)).catch(() => {});
  }, [service]);

  const over = summary?.servicesOverErrorBudget ?? [];

  return (
    <main>
      <header>
        <div>
          <h1>Service usage</h1>
          <p className="sub">Last 30 days · eight services · requests, errors, latency, cost</p>
        </div>
        <label className="filter">
          Service
          <select value={service} onChange={(e) => setService(e.target.value)} aria-label="Filter by service">
            <option value="all">All services</option>
            {services.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </header>

      {error && <p className="error">{error}</p>}

      {summary && (
        <>
          {/* The three decision numbers: what needs attention, what it costs, how it feels. */}
          <section className="kpis">
            <article className={`kpi ${over.length ? "warn" : "ok"}`}>
              <span className="kpi-label">Services over 1% error budget</span>
              <strong>{over.length}</strong>
              <span className="kpi-note">
                {over.length ? over.join(", ") : "All services within budget"}
                {summary.worstService && ` · worst: ${summary.worstService.name} at ${summary.worstService.errorRatePct}%`}
              </span>
            </article>
            <article className="kpi">
              <span className="kpi-label">30-day cost</span>
              <strong>{fmtUsd(summary.totalCostUsd)}</strong>
              <span className="kpi-note">
                {summary.costTrendPct >= 0 ? "▲" : "▼"} {Math.abs(summary.costTrendPct)}% last 7d vs prior 7d · $
                {summary.costPer1kRequestsUsd.toFixed(2)} per 1k requests
              </span>
            </article>
            <article className="kpi">
              <span className="kpi-label">Error rate · p95 latency</span>
              <strong>
                {summary.errorRatePct}% <small>/ {summary.weightedP95LatencyMs} ms</small>
              </strong>
              <span className="kpi-note">
                {fmtCompact(summary.totalRequests)} requests · {fmtInt(summary.totalErrors)} errors
                {service !== "all" && ` · ${service} only`}
              </span>
            </article>
          </section>

          {points.length > 0 && <Chart points={points} />}

          <section className="card">
            <div className="card-head">
              <h2>By service</h2>
              <span className="hint">Sorted by error rate — click a row to filter</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th className="num">Requests</th>
                    <th className="num">Error rate</th>
                    <th className="num">p95</th>
                    <th className="num">Cost</th>
                    <th className="num">$/1k req</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.service}
                      className={service === r.service ? "selected" : ""}
                      onClick={() => setService(service === r.service ? "all" : r.service)}
                    >
                      <td className="mono">{r.service}</td>
                      <td className="num">{fmtCompact(r.requests)}</td>
                      <td className="num">{r.errorRatePct}%</td>
                      <td className="num">{r.weightedP95LatencyMs} ms</td>
                      <td className="num">{fmtUsd(r.costUsd)}</td>
                      <td className="num">${r.costPer1kRequestsUsd.toFixed(2)}</td>
                      <td>
                        <span className={`badge ${r.overErrorBudget ? "bad" : "good"}`}>
                          {r.overErrorBudget ? "Over budget" : "Healthy"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <footer>
            Seeded demo dataset (deterministic, 30 days × 8 services). p95 is request-weighted across days.
            API: <code>/api/summary</code> · <code>/api/timeseries</code> · <code>/api/breakdown</code>
          </footer>
        </>
      )}
    </main>
  );
}
