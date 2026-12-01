import { readFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import { runBookingDemo } from "./booking-demo.ts";
import { getDianaTelemetry } from "./diana-telemetry.mjs";

const host = "127.0.0.1";
const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("Invalid demo port");
const origin = `http://${host}:${port}`;
const allowedOrigins = new Set([
  origin,
  process.env.QORE_WEB_ORIGIN ?? "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/demo.js", ["demo.js", "text/javascript; charset=utf-8"]],
  ["/demo.css", ["demo.css", "text/css; charset=utf-8"]],
]);

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

let running = false;

const server = createServer(async (req, res) => {
  res.setHeader("Content-Security-Policy", "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.headers.host !== `${host}:${port}`) {
    json(res, 403, { error: "Use the loopback URL printed by the demo." });
    return;
  }

  if (req.method === "POST" && req.url === "/api/demo") {
    if (!req.headers.origin || !allowedOrigins.has(req.headers.origin)) {
      json(res, 403, { error: "The demo must be started from its local page." });
      return;
    }
    if (running) {
      json(res, 409, { error: "A demo run is already in progress." });
      return;
    }
    running = true;
    try {
      json(res, 200, await runBookingDemo());
    } catch (error) {
      console.error(error);
      json(res, 500, { error: "The local run failed. Check the demo terminal for the test or setup error." });
    } finally {
      running = false;
    }
    return;
  }
  if (req.method === "GET" && req.url === "/api/diana") {
    try {
      const result = await getDianaTelemetry();
      json(res, 200, result.telemetry);
    } catch (error) {
      json(res, 500, { error: error instanceof Error ? error.message : "Diana telemetry failed." });
    }
    return;
  }

  const asset = req.method === "GET" && assets.get(req.url ?? "");
  if (!asset) {
    json(res, 404, { error: "Not found." });
    return;
  }
  try {
    const content = await readFile(new URL(`../demo/${asset[0]}`, import.meta.url));
    res.writeHead(200, { "Content-Type": asset[1], "Cache-Control": "no-store" });
    res.end(content);
  } catch (error) {
    console.error(error);
    json(res, 500, { error: "Demo asset unavailable." });
  }
});

server.listen(port, host, () => console.log(`QoreLease local demo at ${origin}`));
