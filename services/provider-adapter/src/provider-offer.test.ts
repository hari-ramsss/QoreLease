import assert from "node:assert/strict";
import test from "node:test";
import { recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { PROVIDER_OFFER_TYPES, type ProviderOfferAuthorization } from "./provider-offer.ts";

test("provider offer signatures bind terms, chain, and escrow", async () => {
  const account = privateKeyToAccount(
    "0x0000000000000000000000000000000000000000000000000000000000000c1c",
  );
  const domain = {
    name: "QoreLease",
    version: "1",
    chainId: 31_337,
    verifyingContract: "0x0000000000000000000000000000000000001234" as const,
  };
  const offer: ProviderOfferAuthorization = {
    providerId: "provider-a",
    slotId: "slot-1",
    providerPayout: account.address,
    pricePerUnit: 1_000_000n,
    maxUnits: 100,
    termsHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
    slotTermsHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
    startTime: 1_750_000_000n,
    endTime: 1_750_000_600n,
    minSuccessBps: 9_800,
    maxP95LatencyMs: 800,
    expiration: 1_750_000_300n,
    nonce: 7n,
  };
  const data = {
    domain,
    types: PROVIDER_OFFER_TYPES,
    primaryType: "ProviderOffer" as const,
    message: offer,
  };
  const signature = await account.signTypedData(data);
  const signer = await recoverTypedDataAddress({ ...data, signature });
  assert.equal(signer, account.address);

  const changedTerms = await recoverTypedDataAddress({
    ...data,
    message: { ...offer, pricePerUnit: offer.pricePerUnit + 1n },
    signature,
  });
  assert.notEqual(changedTerms, account.address);

  const changedChain = await recoverTypedDataAddress({
    ...data,
    domain: { ...domain, chainId: domain.chainId + 1 },
    signature,
  });
  assert.notEqual(changedChain, account.address);

  const changedEscrow = await recoverTypedDataAddress({
    ...data,
    domain: { ...domain, verifyingContract: "0x0000000000000000000000000000000000005678" },
    signature,
  });
  assert.notEqual(changedEscrow, account.address);
});
