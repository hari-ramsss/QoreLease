import type { GateItem, ProviderOffer } from "../types/qorelease.ts";

export const INITIAL_OFFERS: ProviderOffer[] = [
  {
    id: "offer-swift",
    source: "sample-fixture",
    archetype: "Swift",
    tagline: "Latency-first AI inference cluster (Live on Diana 9800)",
    providerId: "provider-swift-01",
    slotId: "slot-2026-12-02-a",
    serviceType: "invoice-extraction-v1",
    pricePerUnitFusd: 0.34,
    availableUnits: 30,
    totalUnits: 100,
    p95LatencyMs: 320,
    successRateBps: 9940,
    windowLabel: "24h live window · Diana 9800",
    bondAvailableUqor: 3_000_000,
    bondPerUnitUqor: 100_000,
    termsHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
    slotTermsHash: "0xaaaa11111111111111111111111111111111111111111111111111111111aaaa",
    accent: "#0f52ba",
  },
];

export const DIANA_GATES: GateItem[] = [
  {
    id: "G0-A",
    name: "Staking Query (AllDelegations)",
    status: "BLOCKED_ON_GOV",
    summary:
      "Proposal #58 (staking-probe upload) was rejected. AllDelegations behavior in the deployed Diana runtime remains unverified.",
  },
  {
    id: "G0-B",
    name: "Native Bank Effects via Bridge",
    status: "NOT_VERIFIED",
    summary:
      "Verify BankMsg::Send bond release/penalty and rollback inside a 0x0901 bridge transaction on Diana.",
  },
  {
    id: "G0-C",
    name: "Mapped Escrow Identity & Auth Window",
    status: "NOT_VERIFIED",
    summary:
      "Verify the deployed QoreLeaseEscrow qor1... mapped caller identity and scoped PQC EVM authorization window.",
  },
  {
    id: "G0-D",
    name: "Cross-VM Atomicity & v2 Response",
    status: "NOT_VERIFIED",
    summary:
      "Capture real 0x0901 Response.data encoding and prove Native rejection + EVM revert rollback in both directions.",
  },
  {
    id: "G0-E",
    name: "Governance Upload, Instantiation & Pin",
    status: "BLOCKED_ON_GOV",
    summary:
      "Product registry Wasm is built locally. MsgStoreCode remains blocked; product contract is not uploaded, instantiated, or allowlisted.",
  },
];
