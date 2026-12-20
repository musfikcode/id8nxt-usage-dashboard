import { Hono } from "hono";
import { breakdown, isKnownService, summarize, timeseries } from "./aggregate.js";
import { SERVICES, USAGE } from "./data.js";

export const app = new Hono();

function serviceParam(c: { req: { query: (k: string) => string | undefined } }) {
  return c.req.query("service") ?? "all";
}

app.get("/api/health", (c) => c.json({ ok: true }));

app.get("/api/services", (c) => c.json({ services: [...SERVICES] }));

app.get("/api/summary", (c) => {
  const service = serviceParam(c);
  if (!isKnownService(service)) {
    return c.json({ error: `Unknown service: ${service}` }, 400);
  }
  return c.json(summarize(USAGE, service));
});

app.get("/api/timeseries", (c) => {
  const service = serviceParam(c);
  if (!isKnownService(service)) {
    return c.json({ error: `Unknown service: ${service}` }, 400);
  }
  return c.json({ service, points: timeseries(USAGE, service) });
});

app.get("/api/breakdown", (c) => c.json({ services: breakdown(USAGE) }));
