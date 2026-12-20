export interface UsageRecord {
  date: string; // ISO yyyy-mm-dd
  service: string;
  requests: number;
  errors: number;
  p95LatencyMs: number;
  costUsd: number;
}

export interface Summary {
  scope: string; // "all" or a service name
  days: number;
  totalRequests: number;
  totalErrors: number;
  errorRatePct: number;
  totalCostUsd: number;
  costPer1kRequestsUsd: number;
  weightedP95LatencyMs: number;
  /** Decision number: services whose 30-day error rate exceeds the 1% budget. */
  servicesOverErrorBudget: string[];
  /** Decision number: % change in cost, last 7 days vs the 7 days before. */
  costTrendPct: number;
  /** Decision number: service with the highest error rate in scope. */
  worstService: { name: string; errorRatePct: number } | null;
}

export interface DayPoint {
  date: string;
  requests: number;
  errors: number;
  errorRatePct: number;
  costUsd: number;
  p95LatencyMs: number;
}

export interface ServiceBreakdown {
  service: string;
  requests: number;
  errors: number;
  errorRatePct: number;
  costUsd: number;
  costPer1kRequestsUsd: number;
  weightedP95LatencyMs: number;
  overErrorBudget: boolean;
}
