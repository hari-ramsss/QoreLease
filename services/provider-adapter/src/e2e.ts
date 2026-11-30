/** Local Phase 5 run with an in-memory reservation and an invoice extraction API. */
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { runInvoiceDemo } from "./demo-workload.ts";
import { encodeSettlement } from "./monitor.ts";
import { InMemoryNativeClient, fixtureJob, fixtureReservation, fixtureSlot } from "./nativeClient.ts";

async function main(): Promise<void> {
  const job = fixtureJob({ requestedUnits: 70, permittedUnits: 70 });
  const native = new InMemoryNativeClient(1_750_000_000);
  native.seedSlot(fixtureSlot(job, { totalUnits: 100, reservedUnits: 70 }));
  native.seedReservation(fixtureReservation(job, { units: 70 }));

  const target = { chainId: 31_337, escrow: "0x0000000000000000000000000000000000000001" } as const;
  const { delivery, first, second } = await runInvoiceDemo(native, job, target,
    [privateKeyToAccount(generatePrivateKey()), privateKeyToAccount(generatePrivateKey())]);
  console.log(`Provider delivered ${delivery.completedUnits} invoice extractions`);
  console.log("Two monitor identities signed their own workload observations.");
  console.log(JSON.stringify({ target, monitorA: first.monitor, monitorB: second.monitor, reportA: first.report,
    reportB: second.report, calldataBytes: (encodeSettlement(first, second).length - 2) / 2 }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
