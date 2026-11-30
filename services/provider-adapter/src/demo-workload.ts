import type { LocalAccount } from "viem";
import { ProviderAdapter } from "./adapter.ts";
import { observeDelivery, type SettlementTarget } from "./monitor.ts";
import type { Job, NativeClient } from "./types.ts";
import { createOpenAICompatServer, HttpWorkloadClient } from "./workload.ts";

export async function runInvoiceDemo(
  native: NativeClient,
  job: Job,
  target: SettlementTarget,
  monitors: readonly [LocalAccount, LocalAccount],
) {
  const server = createOpenAICompatServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no local port");
    const endpoint = `http://127.0.0.1:${address.port}/v1/chat/completions`;
    const adapter = () => new ProviderAdapter(native, new HttpWorkloadClient(endpoint), job.providerId);
    const delivery = await adapter().execute(job);
    if (delivery.completedUnits !== job.requestedUnits || delivery.failedUnits !== 0) {
      throw new Error(`unexpected delivery: ${delivery.completedUnits} completed, ${delivery.failedUnits} failed`);
    }

    const [first, second] = await Promise.all([
      observeDelivery(adapter(), job, monitors[0], target),
      observeDelivery(adapter(), job, monitors[1], target),
    ]);
    if (first.report.deliveredUnits !== delivery.completedUnits || second.report.deliveredUnits !== delivery.completedUnits
        || first.report.resultsHash !== second.report.resultsHash) {
      throw new Error("monitor observations disagree");
    }
    return { delivery, first, second };
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}
