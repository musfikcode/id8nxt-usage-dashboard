import type { UsageRecord } from "../shared/types.js";

/**
 * Deterministic seed dataset: 30 days x 8 services.
 * A seeded PRNG (mulberry32) makes every run produce identical data,
 * so the dashboard, tests and screenshots always agree. Each service
 * has its own baseline volume, error profile, latency and unit cost,
 * plus weekly seasonality and a couple of deliberate incidents so the
 * decision numbers actually have something to say.
 */

export const SERVICES = [
  "api-gateway",
  "auth",
  "billing",
  "search",
  "notifications",
  "media",
  "analytics",
  "recommendations",
] as const;

export const DAYS = 30;
export const ERROR_BUDGET_PCT = 1;

interface ServiceProfile {
  baseRequests: number;
  baseErrorRate: number; // fraction
  baseP95Ms: number;
  costPer1kUsd: number;
  growthPerDay: number; // fraction
}

const PROFILES: Record<string, ServiceProfile> = {
  "api-gateway": { baseRequests: 1_850_000, baseErrorRate: 0.0021, baseP95Ms: 142, costPer1kUsd: 0.11, growthPerDay: 0.004 },
  auth: { baseRequests: 640_000, baseErrorRate: 0.0014, baseP95Ms: 98, costPer1kUsd: 0.09, growthPerDay: 0.003 },
  billing: { baseRequests: 118_000, baseErrorRate: 0.0042, baseP95Ms: 260, costPer1kUsd: 0.42, growthPerDay: 0.002 },
  search: { baseRequests: 920_000, baseErrorRate: 0.0068, baseP95Ms: 310, costPer1kUsd: 0.28, growthPerDay: 0.006 },
  notifications: { baseRequests: 480_000, baseErrorRate: 0.0095, baseP95Ms: 185, costPer1kUsd: 0.16, growthPerDay: 0.005 },
  media: { baseRequests: 1_240_000, baseErrorRate: 0.0033, baseP95Ms: 420, costPer1kUsd: 0.35, growthPerDay: 0.007 },
  analytics: { baseRequests: 260_000, baseErrorRate: 0.0051, baseP95Ms: 540, costPer1kUsd: 0.51, growthPerDay: 0.008 },
  recommendations: { baseRequests: 705_000, baseErrorRate: 0.0128, baseP95Ms: 365, costPer1kUsd: 0.47, growthPerDay: 0.009 },
};

/** Deliberate incidents: [service, dayIndex, errorMultiplier, latencyMultiplier] */
const INCIDENTS: Array<[string, number, number, number]> = [
  ["notifications", 11, 4.5, 1.8],
  ["search", 19, 3.2, 1.6],
  ["recommendations", 24, 2.6, 1.4],
];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fixed end date so the dataset never shifts under the reader. */
const END_DATE = new Date(Date.UTC(2026, 11, 20));

export function generateUsage(): UsageRecord[] {
  const rand = mulberry32(20261220);
  const records: UsageRecord[] = [];

  for (let day = 0; day < DAYS; day++) {
    const date = new Date(END_DATE);
    date.setUTCDate(date.getUTCDate() - (DAYS - 1 - day));
    const iso = date.toISOString().slice(0, 10);
    const dow = date.getUTCDay();
    const weekendDip = dow === 0 || dow === 6 ? 0.78 : 1;

    for (const service of SERVICES) {
      const p = PROFILES[service];
      const noise = 0.92 + rand() * 0.16;
      const requests = Math.round(
        p.baseRequests * weekendDip * noise * (1 + p.growthPerDay) ** day,
      );

      let errorRate = p.baseErrorRate * (0.75 + rand() * 0.5);
      let latency = p.baseP95Ms * (0.9 + rand() * 0.2);
      for (const [svc, incidentDay, errMul, latMul] of INCIDENTS) {
        if (svc === service && incidentDay === day) {
          errorRate *= errMul;
          latency *= latMul;
        }
      }

      const errors = Math.round(requests * errorRate);
      const costUsd = Number(((requests / 1000) * p.costPer1kUsd * (0.97 + rand() * 0.06)).toFixed(2));

      records.push({
        date: iso,
        service,
        requests,
        errors,
        p95LatencyMs: Math.round(latency),
        costUsd,
      });
    }
  }
  return records;
}

export const USAGE: UsageRecord[] = generateUsage();
