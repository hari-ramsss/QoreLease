import { readFile } from "node:fs/promises";
import { isAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ProviderAdapter } from "./adapter.ts";
import { encodeSettlement, observeDelivery, type SettlementTarget, type SignedDelivery } from "./monitor.ts";
import { CosmWasmNativeClient } from "./nativeClient.ts";
import type { Job } from "./types.ts";
import { HttpWorkloadClient } from "./workload.ts";

interface MonitorJob {
  target: SettlementTarget;
  restUrl: string;
  registry: string;
  endpoint: string;
  job: Job;
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"));
}

async function main() {
  const [command, first, second] = process.argv.slice(2);
  if (command === "encode" && first && second) {
    const reportA = await readJson(first) as SignedDelivery;
    const reportB = await readJson(second) as SignedDelivery;
    console.log(encodeSettlement(reportA, reportB));
    return;
  }
  if (command !== "observe" || !first || second) {
    throw new Error("usage: npm run monitor -- observe job.json | encode monitor-a.json monitor-b.json");
  }

  const privateKey = process.env.QORELEASE_MONITOR_PRIVATE_KEY;
  if (!privateKey || !/^0x[\da-fA-F]{64}$/.test(privateKey)) {
    throw new Error("configure QORELEASE_MONITOR_PRIVATE_KEY in this monitor's environment");
  }
  const config = await readJson(first) as MonitorJob;
  if (!Number.isSafeInteger(config.target.chainId) || config.target.chainId <= 0 || !isAddress(config.target.escrow)) {
    throw new Error("invalid settlement chain ID or escrow address");
  }
  const native = new CosmWasmNativeClient(config.restUrl, config.registry);
  const adapter = new ProviderAdapter(native, new HttpWorkloadClient(config.endpoint), config.job.providerId);
  const signed = await observeDelivery(adapter, config.job, privateKeyToAccount(privateKey as Hex), config.target);
  console.log(JSON.stringify(signed));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "monitor failed");
  process.exitCode = 1;
});
