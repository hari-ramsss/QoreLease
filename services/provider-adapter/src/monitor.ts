import { encodeFunctionData, type Address, type Hex, type LocalAccount } from "viem";
import type { ProviderAdapter } from "./adapter.ts";
import { stableHash } from "./nativeClient.ts";
import type { Job } from "./types.ts";

const fields = [
  { name: "jobId", type: "bytes32" },
  { name: "termsHash", type: "bytes32" },
  { name: "observedFrom", type: "uint64" },
  { name: "observedTo", type: "uint64" },
  { name: "attemptedUnits", type: "uint32" },
  { name: "deliveredUnits", type: "uint32" },
  { name: "p95LatencyMs", type: "uint32" },
  { name: "resultsHash", type: "bytes32" },
] as const;

export const deliveryReportTypes = { DeliveryReport: fields } as const;

export interface SettlementTarget {
  chainId: number;
  escrow: Address;
}

export interface DeliveryReport {
  jobId: Hex;
  termsHash: Hex;
  observedFrom: number;
  observedTo: number;
  attemptedUnits: number;
  deliveredUnits: number;
  p95LatencyMs: number;
  resultsHash: Hex;
}

export interface SignedDelivery {
  monitor: Address;
  report: DeliveryReport;
  signature: Hex;
}

export function deliveryDomain(target: SettlementTarget) {
  return { name: "QoreLease", version: "1", chainId: target.chainId, verifyingContract: target.escrow } as const;
}

export function typedReport(report: DeliveryReport) {
  return { ...report, observedFrom: BigInt(report.observedFrom), observedTo: BigInt(report.observedTo) };
}

function hash32(value: string): Hex {
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) throw new Error("invalid 32-byte report hash");
  return value as Hex;
}

/** Each monitor runs its own adapter against the workload API and signs its observations. */
export async function observeDelivery(
  adapter: ProviderAdapter,
  job: Job,
  signer: LocalAccount,
  target: SettlementTarget,
): Promise<SignedDelivery> {
  const execution = await adapter.execute(job);
  if (execution.attemptedUnits === 0) throw new Error("no workload requests were attempted");
  const report: DeliveryReport = {
    jobId: hash32(execution.jobId),
    termsHash: hash32(execution.termsHash),
    observedFrom: execution.startedAt,
    observedTo: execution.finishedAt,
    attemptedUnits: execution.attemptedUnits,
    deliveredUnits: execution.completedUnits,
    p95LatencyMs: Math.ceil(execution.p95LatencyMs),
    resultsHash: hash32("0x" + stableHash(execution.outputHashes)),
  };
  const signature = await signer.signTypedData({
    domain: deliveryDomain(target),
    types: deliveryReportTypes,
    primaryType: "DeliveryReport",
    message: typedReport(report),
  });
  return { monitor: signer.address, report, signature };
}

const settlementAbi = [{
  type: "function",
  name: "settleWithEvidence",
  stateMutability: "nonpayable",
  inputs: [
    { name: "reports", type: "tuple[2]", components: fields },
    { name: "signatures", type: "bytes[2]" },
  ],
  outputs: [],
}] as const;

export function encodeSettlement(first: SignedDelivery, second: SignedDelivery): Hex {
  return encodeFunctionData({
    abi: settlementAbi,
    functionName: "settleWithEvidence",
    args: [[typedReport(first.report), typedReport(second.report)], [first.signature, second.signature]],
  });
}
