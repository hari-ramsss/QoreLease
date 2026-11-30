/** Local Phase 5 run with an in-memory reservation and an invoice extraction API. */
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { ProviderAdapter } from "./adapter.ts";
import { encodeSettlement, observeDelivery } from "./monitor.ts";
import { InMemoryNativeClient, fixtureJob, fixtureReservation, fixtureSlot } from "./nativeClient.ts";
import { createOpenAICompatServer, HttpWorkloadClient } from "./workload.ts";

async function main(): Promise<void> {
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
    const job = fixtureJob({ requestedUnits: 70, permittedUnits: 70 });
    const native = new InMemoryNativeClient(1_750_000_000);
    native.seedSlot(fixtureSlot(job, { totalUnits: 100, reservedUnits: 70 }));
    native.seedReservation(fixtureReservation(job, { units: 70 }));

    const provider = new ProviderAdapter(native, new HttpWorkloadClient(endpoint), job.providerId);
    const delivery = await provider.execute(job);
    if (delivery.completedUnits !== 70 || delivery.failedUnits !== 0) {
      throw new Error(`unexpected delivery: ${delivery.completedUnits} completed, ${delivery.failedUnits} failed`);
    }
    console.log(`Provider delivered ${delivery.completedUnits} invoice extractions`);

    const target = { chainId: 31_337, escrow: "0x0000000000000000000000000000000000000001" } as const;
    const observe = () => observeDelivery(
      new ProviderAdapter(native, new HttpWorkloadClient(endpoint), job.providerId),
      job,
      privateKeyToAccount(generatePrivateKey()),
      target,
    );
    const [first, second] = await Promise.all([observe(), observe()]);
    if (first.report.deliveredUnits !== delivery.completedUnits || second.report.deliveredUnits !== delivery.completedUnits
        || first.report.resultsHash !== second.report.resultsHash) {
      throw new Error("monitor observations disagree");
    }
    console.log("Two monitor identities signed their own workload observations.");
    console.log(JSON.stringify({ target, monitorA: first.monitor, monitorB: second.monitor, reportA: first.report,
      reportB: second.report, calldataBytes: (encodeSettlement(first, second).length - 2) / 2 }, null, 2));
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
