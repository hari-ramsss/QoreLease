import { readFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import { runBookingDemo } from "./booking-demo.ts";

const host = "127.0.0.1";
const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("Invalid demo port");
const origin = `http://${host}:${port}`;
const rest = "https://api-testnet.qore.host";
const precompile = "0x0000000000000000000000000000000000000901";
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/demo.js", ["demo.js", "text/javascript; charset=utf-8"]],
  ["/demo.css", ["demo.css", "text/css; charset=utf-8"]],
]);

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function diana(path: string) {
  const response = await fetch(rest + path, {
    headers: { "User-Agent": "QoreLease-Local-Demo/1.0" }, signal: AbortSignal.timeout(6_000),
  });
  if (!response.ok) throw new Error(`Diana HTTP ${response.status}`);
  return response.json();
}

async function networkStatus() {
  const calls = await Promise.allSettled([
    diana("/cosmos/base/tendermint/v1beta1/blocks/latest"),
    diana("/cosmos/gov/v1/proposals/58"),
    diana("/qorechain/crossvm/v1/params"),
    diana("/cosmos/evm/vm/v1/params"),
  ]);
  const [blocks, vote, bridge, evm] = calls.map((call) => call.status === "fulfilled" ? call.value : null);
  const header = (blocks?.sdk_block ?? blocks?.block)?.header;
  const bridgeParams = bridge?.params ?? bridge;
  return {
    chainId: header?.chain_id ?? null,
    height: header?.height ?? null,
    proposal: vote?.proposal?.status ?? null,
    votingEnds: vote?.proposal?.voting_end_time ?? null,
    bridgeEnabled: bridgeParams?.enabled ?? null,
    allowlistedTargets: bridgeParams?.bridge_allowed_targets?.length ?? null,
    precompileActive: evm?.params?.active_static_precompiles?.some((address: string) =>
      address.toLowerCase() === precompile) ?? null,
  };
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
    if (req.headers.origin !== origin) {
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
    json(res, 200, await networkStatus());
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
