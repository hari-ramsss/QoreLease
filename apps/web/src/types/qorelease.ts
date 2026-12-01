export type WorkspaceTab =
  | "overview"
  | "buyer"
  | "provider"
  | "monitors"
  | "diana";

export type PriorityMode = "latency" | "capacity" | "price";

export interface ProviderOffer {
  id: string;
  source: "sample-fixture" | "local-ui-simulation";
  archetype: "Swift" | "Atlas" | "Lean";
  tagline: string;
  providerId: string;
  slotId: string;
  serviceType: string;
  pricePerUnitFusd: number;
  availableUnits: number;
  totalUnits: number;
  p95LatencyMs: number;
  successRateBps: number;
  windowLabel: string;
  bondAvailableUqor: number;
  bondPerUnitUqor: number;
  termsHash: string;
  slotTermsHash: string;
  accent: string;
}

export type JobStep =
  | "idle"
  | "created"
  | "funded"
  | "reserved"
  | "executing"
  | "evidenced"
  | "settled"
  | "rolled_back";

export interface SimJob {
  executionMode: "local-ui-simulation";
  jobId: string;
  buyer: string;
  providerId: string;
  archetype: string;
  slotId: string;
  units: number;
  pricePerUnitFusd: number;
  totalEscrowFusd: number;
  minSuccessBps: number;
  maxP95LatencyMs: number;
  deliveredUnits: number;
  failedUnits: number;
  observedP95Ms: number;
  slaBreached: boolean;
  providerPaidFusd: number;
  buyerRefundedFusd: number;
  bondLockedUqor: number;
  bondSlashedUqor: number;
  state: JobStep;
  termsHash: string;
  createdAt: string;
}

export interface LocalEvmDemoResult {
  source: "local-evm-mock-transaction";
  chainId: number;
  escrowAddress: string;
  capacity: number;
  reserved: number;
  availableAfterRejection: number;
  rejectedUnits: number;
  buyerBefore: string;
  buyerAfter: string;
  allowanceUnchanged: boolean;
  held: string;
  providerPaid: string;
  escrowAfterSettlement: string;
  jobId: string;
  bookingHash: string;
  rejectedHash: string;
  settlementHash: string;
  settlementBlock: string;
  providerAuthorization: {
    providerId: string;
    slotId: string;
    providerPayout: string;
    pricePerUnit: string;
    maxUnits: number;
    acceptedUnits: number;
    termsHash: string;
    slotTermsHash: string;
    startTime: string;
    endTime: string;
    minSuccessBps: number;
    maxP95LatencyMs: number;
    expiration: string;
    nonce: string;
    domainChainId: number;
    verifyingContract: string;
    signature: string;
  };
  completedUnits: number;
  failedUnits: number;
  p95LatencyMs: number;
  monitors: {
    monitor: string;
    report: {
      attemptedUnits: number;
      deliveredUnits: number;
      p95LatencyMs: number;
      resultsHash: string;
    };
    signature: string;
  }[];
  forcedRollback: boolean;
  partialRefundVerified: boolean;
}

export interface TelemetryMetric<T> {
  value: T | null;
  status: "live" | "stale" | "unavailable";
  observedAt: string | null;
  endpoint: string;
  error: string | null;
}

export interface DianaLiveStatus {
  checkedAt: string;
  network: string;
  restBase: string;
  evmRpc: string;
  metrics: {
    nativeChainId: TelemetryMetric<string>;
    latestHeight: TelemetryMetric<string>;
    latestBlockTime: TelemetryMetric<string>;
    evmChainId: TelemetryMetric<number>;
    crossvmEnabled: TelemetryMetric<boolean>;
    allowedTargets: TelemetryMetric<string[]>;
    targetPins: TelemetryMetric<Record<string, unknown>[]>;
    codeUploadPermission: TelemetryMetric<string>;
    instantiatePermission: TelemetryMetric<string>;
    circuitDisabledList: TelemetryMetric<string[]>;
    proposal58: TelemetryMetric<{ status: string; reason: string | null; votingEndsAt: string | null }>;
    activeEvmPrecompiles: TelemetryMetric<string[]>;
    governanceVotingParams: TelemetryMetric<Record<string, unknown>>;
    evmAuthorizationWindow: TelemetryMetric<Record<string, unknown>>;
  };
}

export interface GateItem {
  id: string;
  name: string;
  status: "NOT_VERIFIED" | "BLOCKED_ON_GOV";
  summary: string;
}
