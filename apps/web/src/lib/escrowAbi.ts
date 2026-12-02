import { parseAbi } from "viem";
import { DIANA_CONFIG } from "./diana";

export const ERC20_ABI = parseAbi([
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address account) external view returns (uint256)",
  "function transfer(address to, uint256 amount) external returns (bool)",
]);

export const ESCROW_ABI = [
  {
    type: "function",
    name: "jobCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "jobIdAt",
    stateMutability: "view",
    inputs: [{ name: "index", type: "uint256" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getJobStatus",
    stateMutability: "view",
    inputs: [{ name: "jobId", type: "bytes32" }],
    outputs: [
      { name: "state", type: "uint8" },
      { name: "buyer", type: "address" },
      { name: "providerPayout", type: "address" },
      { name: "units", type: "uint32" },
      { name: "totalEscrow", type: "uint256" },
      { name: "deliveredUnits", type: "uint256" },
      { name: "evidenceAccepted", type: "bool" },
      { name: "evidenceHash", type: "bytes32" },
    ],
  },
  {
    type: "function",
    name: "createRequest",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "request",
        type: "tuple",
        components: [
          { name: "salt", type: "bytes32" },
          { name: "termsHash", type: "bytes32" },
          { name: "slotTermsHash", type: "bytes32" },
          { name: "providerId", type: "string" },
          { name: "slotId", type: "string" },
          { name: "startTime", type: "uint64" },
          { name: "endTime", type: "uint64" },
          { name: "units", type: "uint32" },
          { name: "pricePerUnit", type: "uint256" },
          { name: "minSuccessBps", type: "uint16" },
          { name: "maxP95LatencyMs", type: "uint32" },
        ],
      },
      {
        name: "offer",
        type: "tuple",
        components: [
          { name: "providerId", type: "string" },
          { name: "slotId", type: "string" },
          { name: "providerPayout", type: "address" },
          { name: "pricePerUnit", type: "uint256" },
          { name: "maxUnits", type: "uint32" },
          { name: "termsHash", type: "bytes32" },
          { name: "slotTermsHash", type: "bytes32" },
          { name: "startTime", type: "uint64" },
          { name: "endTime", type: "uint64" },
          { name: "minSuccessBps", type: "uint16" },
          { name: "maxP95LatencyMs", type: "uint32" },
          { name: "expiration", type: "uint64" },
          { name: "nonce", type: "uint256" },
        ],
      },
      { name: "providerSignature", type: "bytes" },
    ],
    outputs: [{ name: "jobId", type: "bytes32" }],
  },
  {
    type: "function",
    name: "acceptOffer",
    stateMutability: "nonpayable",
    inputs: [{ name: "jobId", type: "bytes32" }],
    outputs: [],
  },
  {
    type: "function",
    name: "authorizedMonitor",
    stateMutability: "view",
    inputs: [{ name: "monitor", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "authorizeMonitor",
    stateMutability: "nonpayable",
    inputs: [
      { name: "monitor", type: "address" },
      { name: "allowed", type: "bool" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "submitEvidence",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "reports",
        type: "tuple[2]",
        components: [
          { name: "jobId", type: "bytes32" },
          { name: "termsHash", type: "bytes32" },
          { name: "observedFrom", type: "uint64" },
          { name: "observedTo", type: "uint64" },
          { name: "attemptedUnits", type: "uint32" },
          { name: "deliveredUnits", type: "uint32" },
          { name: "p95LatencyMs", type: "uint32" },
          { name: "resultsHash", type: "bytes32" },
        ],
      },
      { name: "signatures", type: "bytes[2]" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "settle",
    stateMutability: "nonpayable",
    inputs: [{ name: "jobId", type: "bytes32" }],
    outputs: [],
  },
  {
    type: "function",
    name: "finalizeTimeout",
    stateMutability: "nonpayable",
    inputs: [{ name: "jobId", type: "bytes32" }],
    outputs: [],
  },
] as const;

export const PROVIDER_OFFER_DOMAIN = {
  name: "QoreLease",
  version: "1",
  chainId: DIANA_CONFIG.chainId,
  verifyingContract: DIANA_CONFIG.escrowAddress,
} as const;

export const PROVIDER_OFFER_TYPES = {
  ProviderOffer: [
    { name: "providerId", type: "string" },
    { name: "slotId", type: "string" },
    { name: "providerPayout", type: "address" },
    { name: "pricePerUnit", type: "uint256" },
    { name: "maxUnits", type: "uint32" },
    { name: "termsHash", type: "bytes32" },
    { name: "slotTermsHash", type: "bytes32" },
    { name: "startTime", type: "uint64" },
    { name: "endTime", type: "uint64" },
    { name: "minSuccessBps", type: "uint16" },
    { name: "maxP95LatencyMs", type: "uint32" },
    { name: "expiration", type: "uint64" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

export const DELIVERY_REPORT_TYPES = {
  DeliveryReport: [
    { name: "jobId", type: "bytes32" },
    { name: "termsHash", type: "bytes32" },
    { name: "observedFrom", type: "uint64" },
    { name: "observedTo", type: "uint64" },
    { name: "attemptedUnits", type: "uint32" },
    { name: "deliveredUnits", type: "uint32" },
    { name: "p95LatencyMs", type: "uint32" },
    { name: "resultsHash", type: "bytes32" },
  ],
} as const;

export interface SignedProviderOfferPayload {
  offer: {
    providerId: string;
    slotId: string;
    providerPayout: `0x${string}`;
    pricePerUnit: bigint;
    maxUnits: number;
    termsHash: `0x${string}`;
    slotTermsHash: `0x${string}`;
    startTime: bigint;
    endTime: bigint;
    minSuccessBps: number;
    maxP95LatencyMs: number;
    expiration: bigint;
    nonce: bigint;
  };
  signature: `0x${string}`;
}

export const JOB_STATE_LABELS = [
  "None",
  "Created",
  "Funded",
  "Reserved",
  "Settled",
  "Refunded",
] as const;
