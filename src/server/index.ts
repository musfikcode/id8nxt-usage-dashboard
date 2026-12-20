import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { app } from "./app.js";

const port = Number(process.env.PORT ?? 8787);
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dist = join(root, "dist");

// In production the API also serves the built dashboard, so one
// process on one port is the whole deployment.
if (existsSync(join(dist, "index.html"))) {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("*", (c) => c.html(readFileSync(join(dist, "index.html"), "utf8")));
}

serve({ fetch: app.fetch, port }, () => {
  console.log(`Usage dashboard API on http://localhost:${port}`);
});
