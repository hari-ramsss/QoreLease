import type { GateItem, ProviderOffer } from "../types/qorelease.ts";

export const INITIAL_OFFERS: ProviderOffer[] = [
  {
    id: "offer-swift",
    source: "sample-fixture",
    archetype: "Swift",
    tagline: "Latency-first inference cluster",
    providerId: "provider-swift-01",
    slotId: "slot-2026-11-30-a",
    serviceType: "invoice-extraction-v1",
    pricePerUnitFusd: 0.34,
    availableUnits: 120,
    totalUnits: 150,
    p95LatencyMs: 320,
    successRateBps: 9940,
    windowLabel: "15m window · 10:00–10:15 UTC",
    bondAvailableUqor: 420_000,
    bondPerUnitUqor: 1_000,
    termsHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
    slotTermsHash: "0xaaaa11111111111111111111111111111111111111111111111111111111aaaa",
    accent: "#0f52ba",
  },
  {
    id: "offer-atlas",
    source: "sample-fixture",
    archetype: "Atlas",
    tagline: "High-concurrency batch pool",
    providerId: "provider-atlas-02",
    slotId: "slot-2026-11-30-b",
    serviceType: "invoice-extraction-v1",
    pricePerUnitFusd: 0.29,
    availableUnits: 400,
    totalUnits: 500,
    p95LatencyMs: 610,
    successRateBps: 9880,
    windowLabel: "15m window · 10:00–10:15 UTC",
    bondAvailableUqor: 900_000,
    bondPerUnitUqor: 1_000,
    termsHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
    slotTermsHash: "0xbbbb22222222222222222222222222222222222222222222222222222222bbbb",
    accent: "#0d9488",
  },
  {
    id: "offer-lean",
    source: "sample-fixture",
    archetype: "Lean",
    tagline: "Cost-efficient structured node",
    providerId: "provider-lean-03",
    slotId: "slot-2026-11-30-c",
    serviceType: "invoice-extraction-v1",
    pricePerUnitFusd: 0.21,
    availableUnits: 100,
    totalUnits: 100,
    p95LatencyMs: 740,
    successRateBps: 9820,
    windowLabel: "15m window · 10:00–10:15 UTC",
    bondAvailableUqor: 250_000,
    bondPerUnitUqor: 1_000,
    termsHash: "0x3333333333333333333333333333333333333333333333333333333333333333",
    slotTermsHash: "0xcccc33333333333333333333333333333333333333333333333333333333cccc",
    accent: "#d97706",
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
