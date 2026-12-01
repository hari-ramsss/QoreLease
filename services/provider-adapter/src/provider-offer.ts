import type { Address, Hex } from "viem";

export interface ProviderOfferAuthorization {
  providerId: string;
  slotId: string;
  providerPayout: Address;
  pricePerUnit: bigint;
  maxUnits: number;
  termsHash: Hex;
  slotTermsHash: Hex;
  startTime: bigint;
  endTime: bigint;
  minSuccessBps: number;
  maxP95LatencyMs: number;
  expiration: bigint;
  nonce: bigint;
}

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
