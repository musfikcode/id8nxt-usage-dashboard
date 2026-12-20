import assert from "node:assert/strict";
import { test } from "node:test";
import { breakdown, summarize, timeseries } from "../src/server/aggregate.js";
import { DAYS, SERVICES, USAGE, generateUsage } from "../src/server/data.js";
import { app } from "../src/server/app.js";

test("seed dataset is deterministic: 30 days x 8 services", () => {
  assert.equal(USAGE.length, DAYS * SERVICES.length);
  assert.deepEqual(generateUsage(), USAGE);
  assert.equal(new Set(USAGE.map((r) => r.date)).size, 30);
  assert.equal(new Set(USAGE.map((r) => r.service)).size, 8);
  for (const r of USAGE) {
    assert.ok(r.requests > 0 && r.errors >= 0 && r.errors < r.requests);
    assert.ok(r.p95LatencyMs > 0 && r.costUsd > 0);
  }
});

test("summary totals match a manual sum", () => {
  const s = summarize(USAGE);
  assert.equal(s.totalRequests, USAGE.reduce((a, r) => a + r.requests, 0));
  assert.equal(s.totalErrors, USAGE.reduce((a, r) => a + r.errors, 0));
  assert.ok(Math.abs(s.totalCostUsd - USAGE.reduce((a, r) => a + r.costUsd, 0)) < 0.01);
  assert.equal(s.days, 30);
});

test("service filter scopes the summary", () => {
  const s = summarize(USAGE, "auth");
  const rows = USAGE.filter((r) => r.service === "auth");
  assert.equal(s.totalRequests, rows.reduce((a, r) => a + r.requests, 0));
  assert.equal(s.worstService?.name, "auth");
});

test("error-budget decision number flags only services over 1%", () => {
  const rows = breakdown(USAGE);
  for (const row of rows) {
    assert.equal(row.overErrorBudget, row.errorRatePct > 1, row.service);
  }
  // recommendations is seeded unhealthy; auth is seeded healthy.
  assert.ok(rows.find((r) => r.service === "recommendations")!.overErrorBudget);
  assert.ok(!rows.find((r) => r.service === "auth")!.overErrorBudget);
  const s = summarize(USAGE);
  assert.deepEqual(
    [...s.servicesOverErrorBudget].sort(),
    rows.filter((r) => r.overErrorBudget).map((r) => r.service).sort(),
  );
});

test("timeseries has one sorted point per day and sums to the summary", () => {
  const points = timeseries(USAGE);
  assert.equal(points.length, 30);
  assert.deepEqual([...points.map((p) => p.date)].sort(), points.map((p) => p.date));
  assert.equal(points.reduce((a, p) => a + p.requests, 0), summarize(USAGE).totalRequests);

  const filtered = timeseries(USAGE, "search");
  assert.equal(filtered.length, 30);
  assert.equal(filtered.reduce((a, p) => a + p.requests, 0), summarize(USAGE, "search").totalRequests);
});

test("API: summary, timeseries, breakdown, and unknown-service 400", async () => {
  const summary = await app.request("/api/summary?service=billing");
  assert.equal(summary.status, 200);
  assert.equal((await summary.json()).scope, "billing");

  const series = await app.request("/api/timeseries");
  assert.equal(series.status, 200);
  assert.equal((await series.json()).points.length, 30);

  const table = await app.request("/api/breakdown");
  assert.equal((await table.json()).services.length, 8);

  const bad = await app.request("/api/summary?service=nope");
  assert.equal(bad.status, 400);
});
