import type { DayPoint, ServiceBreakdown, Summary, UsageRecord } from "../shared/types.js";
import { ERROR_BUDGET_PCT, SERVICES } from "./data.js";

/** Pure aggregation logic — kept separate from HTTP so it is trivially testable. */

const round = (n: number, dp = 2) => Number(n.toFixed(dp));

export function filterByService(records: UsageRecord[], service?: string): UsageRecord[] {
  if (!service || service === "all") return records;
  return records.filter((r) => r.service === service);
}

export function isKnownService(service: string): boolean {
  return service === "all" || (SERVICES as readonly string[]).includes(service);
}

function totals(records: UsageRecord[]) {
  const requests = records.reduce((s, r) => s + r.requests, 0);
  const errors = records.reduce((s, r) => s + r.errors, 0);
  const cost = records.reduce((s, r) => s + r.costUsd, 0);
  // Request-weighted p95: an approximation (true p95 needs raw samples),
  // documented as such in the README.
  const weightedP95 =
    requests === 0
      ? 0
      : records.reduce((s, r) => s + r.p95LatencyMs * r.requests, 0) / requests;
  return { requests, errors, cost, weightedP95 };
}

export function breakdown(records: UsageRecord[]): ServiceBreakdown[] {
  return SERVICES.map((service) => {
    const rows = records.filter((r) => r.service === service);
    const t = totals(rows);
    const errorRatePct = t.requests === 0 ? 0 : (t.errors / t.requests) * 100;
    return {
      service,
      requests: t.requests,
      errors: t.errors,
      errorRatePct: round(errorRatePct, 3),
      costUsd: round(t.cost),
      costPer1kRequestsUsd: t.requests === 0 ? 0 : round(t.cost / (t.requests / 1000), 3),
      weightedP95LatencyMs: Math.round(t.weightedP95),
      overErrorBudget: errorRatePct > ERROR_BUDGET_PCT,
    };
  }).sort((a, b) => b.errorRatePct - a.errorRatePct);
}

export function summarize(records: UsageRecord[], scope = "all"): Summary {
  const scoped = filterByService(records, scope);
  const t = totals(scoped);
  const dates = [...new Set(scoped.map((r) => r.date))].sort();

  // Cost trend: last 7 days vs the 7 days before that.
  const last7 = new Set(dates.slice(-7));
  const prev7 = new Set(dates.slice(-14, -7));
  const costIn = (set: Set<string>) =>
    scoped.filter((r) => set.has(r.date)).reduce((s, r) => s + r.costUsd, 0);
  const prevCost = costIn(prev7);
  const costTrendPct = prevCost === 0 ? 0 : ((costIn(last7) - prevCost) / prevCost) * 100;

  const rows = breakdown(records);
  const scopedRows = scope === "all" ? rows : rows.filter((r) => r.service === scope);
  const worst = scopedRows[0] ?? null;

  return {
    scope,
    days: dates.length,
    totalRequests: t.requests,
    totalErrors: t.errors,
    errorRatePct: t.requests === 0 ? 0 : round((t.errors / t.requests) * 100, 3),
    totalCostUsd: round(t.cost),
    costPer1kRequestsUsd: t.requests === 0 ? 0 : round(t.cost / (t.requests / 1000), 3),
    weightedP95LatencyMs: Math.round(t.weightedP95),
    servicesOverErrorBudget: rows.filter((r) => r.overErrorBudget).map((r) => r.service),
    costTrendPct: round(costTrendPct, 1),
    worstService: worst ? { name: worst.service, errorRatePct: worst.errorRatePct } : null,
  };
}

export function timeseries(records: UsageRecord[], service = "all"): DayPoint[] {
  const scoped = filterByService(records, service);
  const byDate = new Map<string, UsageRecord[]>();
  for (const r of scoped) {
    const list = byDate.get(r.date) ?? [];
    list.push(r);
    byDate.set(r.date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, rows]) => {
      const t = totals(rows);
      return {
        date,
        requests: t.requests,
        errors: t.errors,
        errorRatePct: t.requests === 0 ? 0 : round((t.errors / t.requests) * 100, 3),
        costUsd: round(t.cost),
        p95LatencyMs: Math.round(t.weightedP95),
      };
    });
}
