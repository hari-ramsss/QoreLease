export type WorkspaceTab =
  | "overview"
  | "buyer"
  | "provider"
  | "monitors"
  | "diana";

export type PriorityMode = "latency" | "capacity" | "price";

export interface ProviderOffer {
  id: string;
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

export interface DianaLiveStatus {
  checkedAt: string;
  evmChainId: number | null;
  latestHeight: string | null;
  crossvmEnabled: boolean | null;
  allowedTargetsCount: number | null;
  allowedTargets: string[];
  codeUploadPermission: string | null;
  circuitDisabledList: string[];
  proposal58Status: string | null;
  proposal58Reason: string | null;
  error?: string;
}

export interface GateItem {
  id: string;
  name: string;
  status: "NOT_VERIFIED" | "BLOCKED_ON_GOV";
  summary: string;
}
