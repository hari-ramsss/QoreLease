import assert from "node:assert/strict";
import { test } from "node:test";
import { ProviderAdapter, AdapterError } from "./adapter.ts";
import {
  InMemoryNativeClient,
  CosmWasmNativeClient,
  fixtureJob,
  fixtureReservation,
  fixtureSlot,
} from "./nativeClient.ts";
import { DeterministicWorkloadClient } from "./workload.ts";
import { recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { deliveryDomain, deliveryReportTypes, encodeSettlement, observeDelivery, typedReport } from "./monitor.ts";

const NOW = 1_750_000_000;

function setup(overrides: Record<string, unknown> = {}) {
  const job = fixtureJob({
    requestedUnits: 70,
    ...overrides,
  } as Parameters<typeof fixtureJob>[0]);
  const native = new InMemoryNativeClient(NOW);
  native.seedSlot(fixtureSlot(job));
  native.seedReservation(fixtureReservation(job));
  const workload = new DeterministicWorkloadClient();
  return { job, native, workload, adapter: new ProviderAdapter(native, workload, job.providerId) };
}

test("valid reservation permits execution and produces a structured report", async () => {
  const { job, adapter, workload } = setup();
  const report = await adapter.execute(job);
  assert.equal(report.jobId, job.jobId);
  assert.equal(report.termsHash, job.termsHash);
  assert.equal(report.requestedUnits, 70);
  assert.equal(report.completedUnits, 70);
  assert.equal(report.failedUnits, 0);
  assert.equal(report.outputHashes.length, 70);
  assert.equal(workload.calls, 70);
  assert.match(report.evidenceHash, /^[0-9a-f]{64}$/);
  assert.ok(report.p95LatencyMs >= report.avgLatencyMs - 3);
});

test("missing reservation rejects execution before any workload call", async () => {
  const { job, adapter, workload } = setup();
  const otherJob = fixtureJob({ jobId: `0x${"b".repeat(64)}` });
  await assert.rejects(
    adapter.execute(otherJob),
    (error: unknown) => error instanceof AdapterError && error.code === "NO_RESERVATION",
  );
  assert.equal(workload.calls, 0);
});

test("expired reservation rejects execution", async () => {
  const { job, adapter, native, workload } = setup();
  native.setClock(job.deadline + 1);
  await assert.rejects(
    adapter.execute(job),
    (error: unknown) => error instanceof AdapterError && error.code === "RESERVATION_EXPIRED",
  );
  assert.equal(workload.calls, 0);
});

test("request exceeding reserved units is rejected", async () => {
  const { job, adapter, workload } = setup({ requestedUnits: 71, permittedUnits: 70 });
  await assert.rejects(
    adapter.execute(job),
    (error: unknown) => error instanceof AdapterError && error.code === "UNITS_EXCEEDED",
  );
  assert.equal(workload.calls, 0);
});

test("terms hash mismatch is rejected", async () => {
  const { job, adapter, native, workload } = setup();
  native.seedReservation(fixtureReservation(job, { termsHash: `0x${"f".repeat(64)}` }));
  await assert.rejects(
    adapter.execute(job),
    (error: unknown) => error instanceof AdapterError && error.code === "TERMS_MISMATCH",
  );
  assert.equal(workload.calls, 0);
});

test("released reservation is rejected and invalid job id fails fast", async () => {
  const { job, adapter, native, workload } = setup();
  native.seedReservation(fixtureReservation(job, { status: "RELEASED" }));
  await assert.rejects(
    adapter.execute(job),
    (error: unknown) => error instanceof AdapterError && error.code === "RESERVATION_INACTIVE",
  );
  await assert.rejects(
    adapter.execute({ ...job, jobId: "not-a-hash" }),
    (error: unknown) => error instanceof AdapterError && error.code === "INVALID_JOB_ID",
  );
  assert.equal(workload.calls, 0);
});

test("independent observations produce EIP-712 signatures and settlement calldata", async () => {
  const first = setup({ requestedUnits: 5 });
  const second = setup({ requestedUnits: 5 });
  const target = { chainId: 31337, escrow: "0x0000000000000000000000000000000000000001" } as const;
  const signerA = privateKeyToAccount("0x" + "01".repeat(32) as `0x${string}`);
  const signerB = privateKeyToAccount("0x" + "02".repeat(32) as `0x${string}`);
  const reportA = await observeDelivery(first.adapter, first.job, signerA, target);
  const reportB = await observeDelivery(second.adapter, second.job, signerB, target);

  assert.equal(first.workload.calls, 5);
  assert.equal(second.workload.calls, 5);
  assert.equal(reportA.report.jobId, first.job.jobId);
  assert.equal(reportA.report.termsHash, first.job.termsHash);
  assert.equal(reportA.report.deliveredUnits, 5);
  assert.equal(reportA.report.resultsHash, reportB.report.resultsHash);
  assert.notEqual(reportA.signature, reportB.signature);
  assert.equal(await recoverTypedDataAddress({
    domain: deliveryDomain(target), types: deliveryReportTypes, primaryType: "DeliveryReport",
    message: typedReport(reportA.report), signature: reportA.signature,
  }), signerA.address);
  assert.match(encodeSettlement(reportA, reportB), /^0x[0-9a-f]+$/);
});

test("a slot with distinct published terms is enforced and only opens at its start time", async () => {
  const { job, native, adapter, workload } = setup({ slotTermsHash: `0x${"2".repeat(64)}` });
  const slot = fixtureSlot(job, { startTime: NOW + 1, termsHash: job.slotTermsHash });
  native.seedSlot(slot);
  await assert.rejects(adapter.execute(job), { code: "WORK_WINDOW_NOT_OPEN" });
  assert.equal(workload.calls, 0);
  native.setClock(NOW + 1);
  assert.equal((await adapter.execute(job)).completedUnits, 70);
});

test("Native REST queries use registry data and reject unsafe amounts", async () => {
  const { job } = setup();
  let units = "70";
  const request: typeof fetch = async (input) => {
    const path = String(input).split("/smart/")[1];
    const query = JSON.parse(Buffer.from(decodeURIComponent(path), "base64").toString());
    if (query.reservation) {
      assert.deepEqual(query.reservation, { job_id: job.jobId });
      return Response.json({ data: { job_id: job.jobId, provider_id: job.providerId,
        slot_id: job.slotId, terms_hash: job.termsHash, units, status: "active", expires_at: job.deadline } });
    }
    assert.deepEqual(query.slot, { provider_id: job.providerId, slot_id: job.slotId });
    return Response.json({ data: { slot: { provider_id: job.providerId, slot_id: job.slotId,
      service_type: job.serviceType, start_time: 1_700_000_000, end_time: job.deadline,
      total_units: "100", reserved_units: "70", consumed_units: "0", terms_hash: job.termsHash, active: true } } });
  };
  const client = new CosmWasmNativeClient("https://diana.example", "qor1test", request);
  assert.equal((await client.queryReservation(job.jobId))?.units, 70);
  assert.equal((await client.querySlot(job.providerId, job.slotId))?.totalUnits, 100);
  units = "9007199254740992";
  await assert.rejects(client.queryReservation(job.jobId), /unsafe Native registry integer/);
});
