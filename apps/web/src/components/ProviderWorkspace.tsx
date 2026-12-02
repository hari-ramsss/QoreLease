import { useEffect, useState } from "react";
import { CheckCircle2, Plus } from "lucide-react";
import { hashTypedData, parseUnits } from "viem";
import { SplitBar } from "@/components/uibrik/split-bar/split-bar";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import type { DianaWalletState } from "@/hooks/useDianaWallet";
import { DIANA_CONFIG, evmRpcCall, queryCosmWasmSmart, shortAddr } from "@/lib/diana";
import {
  PROVIDER_OFFER_DOMAIN,
  PROVIDER_OFFER_TYPES,
  type SignedProviderOfferPayload,
} from "@/lib/escrowAbi";
import {
  broadcastQoreXNative,
  encodeMsgDelegate,
  encodeMsgExecuteContract,
  getQoreXNative,
} from "@/lib/qorexNative";
import type { ProviderOffer, SimJob } from "@/types/qorelease";

interface ProviderWorkspaceProps {
  wallet: DianaWalletState;
  nativeAddr: string | null;
  onConnectNative: () => Promise<string | null>;
  offers: ProviderOffer[];
  jobs: SimJob[];
  onPublishSlot: (offer: ProviderOffer) => void;
  preSignedOffers?: Record<string, SignedProviderOfferPayload>;
  onSignProviderOffer?: (
    providerId: string,
    payload: SignedProviderOfferPayload
  ) => void;
}

export function ProviderWorkspace({
  wallet,
  nativeAddr,
  onConnectNative,
  offers,
  jobs,
  onPublishSlot,
  preSignedOffers,
  onSignProviderOffer,
}: ProviderWorkspaceProps) {
  const [signingProviderId, setSigningProviderId] = useState<string | null>(null);
  const [signError, setSignError] = useState<string | null>(null);
  const [nativeBusy, setNativeBusy] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [nativeTxHash, setNativeTxHash] = useState<string | null>(null);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [providerId, setProviderId] = useState("provider-atlas-02");
  const [slotId, setSlotId] = useState("slot-2026-12-02-b");
  const [totalUnits, setTotalUnits] = useState(50);
  const [pricePerUnit, setPricePerUnit] = useState(0.29);
  const [p95LatencyMs, setP95LatencyMs] = useState(610);
  const [bondAvailable, setBondAvailable] = useState(5000000);
  const [liveConfig, setLiveConfig] = useState<{
    authorized_escrow: string;
    minimum_stake_uqor: string;
    bond_per_unit_uqor: string;
    breach_penalty_bps: number;
  } | null>(null);

  const [liveBond, setLiveBond] = useState<{
    available_uqor: string;
    locked_uqor: string;
    penalties_paid_uqor: string;
  } | null>(null);

  useEffect(() => {
    queryCosmWasmSmart<{
      authorized_escrow: string;
      minimum_stake_uqor: string;
      bond_per_unit_uqor: string;
      breach_penalty_bps: number;
    }>({ config: {} })
      .then(setLiveConfig)
      .catch(() => {});
    queryCosmWasmSmart<{
      bond: {
        available_uqor: string;
        locked_uqor: string;
        penalties_paid_uqor: string;
      };
    }>({ provider_bond: { provider_id: "provider-swift-01" } })
      .then((res) => setLiveBond(res.bond))
      .catch(() => {});
  }, []);

  const totalBondAvailable = liveBond
    ? Number(liveBond.available_uqor)
    : offers.reduce((sum, o) => sum + o.bondAvailableUqor, 0);
  const totalBondLocked = liveBond
    ? Number(liveBond.locked_uqor)
    : jobs
        .filter((j) => j.state === "reserved")
        .reduce((sum, j) => sum + j.bondLockedUqor, 0);
  const totalBondSlashed = liveBond
    ? Number(liveBond.penalties_paid_uqor)
    : jobs.reduce((sum, j) => sum + j.bondSlashedUqor, 0);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const pid = providerId.trim();
    const sid = slotId.trim();
    if (!pid || !sid || totalUnits <= 0) return;

    if (offers.some((o) => o.providerId === pid && o.slotId === sid)) {
      setPublishNotice(`${pid} · ${sid} is already in the marketplace.`);
      return;
    }

    const newOffer: ProviderOffer = {
      id: `offer-${Date.now()}`,
      source: "local-ui-simulation",
      archetype: "Atlas",
      tagline: "Published on-chain capacity slot",
      providerId: pid,
      slotId: sid,
      serviceType: "invoice-extraction-v1",
      pricePerUnitFusd: Number(pricePerUnit),
      availableUnits: totalUnits,
      totalUnits,
      p95LatencyMs,
      successRateBps: 9900,
      windowLabel: "24h window · live",
      bondAvailableUqor: bondAvailable,
      bondPerUnitUqor: 100000,
      termsHash:
        "0x4444444444444444444444444444444444444444444444444444444444444444",
      slotTermsHash:
        "0xbbbb22222222222222222222222222222222222222222222222222222222bbbb",
      accent: "#0d9488",
    };

    onPublishSlot(newOffer);
    setPublishNotice(`Added ${pid} · ${sid} to the marketplace. Sign EIP-712 Quote on the left card.`);
  };

  const handleSignOfferForProvider = async (offer: ProviderOffer) => {
    if (!wallet.address || !window.ethereum) {
      setSignError("Connect the Provider wallet first.");
      return;
    }
    setSigningProviderId(offer.providerId);
    setSignError(null);
    try {
      if (!wallet.isDianaChain) await wallet.switchToDiana();
      const now = BigInt(Math.floor(Date.now() / 1000));
      let startTime = now - 30n;
      let endTime = now + 3600n;
      let resolvedSlotTerms = (offer.slotTermsHash.startsWith("0x")
        ? offer.slotTermsHash
        : `0x${offer.slotTermsHash}`) as `0x${string}`;
      try {
        const slotResp = await queryCosmWasmSmart<{
          slot: { start_time: number; end_time: number; terms_hash: string };
        }>({ slot: { provider_id: offer.providerId, slot_id: offer.slotId } });
        if (slotResp?.slot) {
          startTime = BigInt(slotResp.slot.start_time);
          endTime = BigInt(slotResp.slot.end_time);
          resolvedSlotTerms = (slotResp.slot.terms_hash.startsWith("0x")
            ? slotResp.slot.terms_hash
            : `0x${slotResp.slot.terms_hash}`) as `0x${string}`;
        }
      } catch {
        // Fallback if slot is not yet published on CosmWasm
      }
      const signedStruct = {
        providerId: offer.providerId,
        slotId: offer.slotId,
        providerPayout: wallet.address as `0x${string}`,
        pricePerUnit: parseUnits(offer.pricePerUnitFusd.toFixed(6), 6),
        maxUnits: Math.max(offer.availableUnits, 1),
        termsHash: (offer.termsHash.startsWith("0x")
          ? offer.termsHash
          : `0x${offer.termsHash}`) as `0x${string}`,
        slotTermsHash: resolvedSlotTerms,
        startTime,
        endTime,
        minSuccessBps: offer.successRateBps,
        maxP95LatencyMs: offer.p95LatencyMs,
        expiration: now + 3600n,
        nonce: BigInt(Date.now()),
      };
      const typedData = {
        types: {
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ],
          ...PROVIDER_OFFER_TYPES,
        },
        primaryType: "ProviderOffer",
        domain: { ...PROVIDER_OFFER_DOMAIN, chainId: DIANA_CONFIG.chainId },
        message: {
          ...signedStruct,
          pricePerUnit: signedStruct.pricePerUnit.toString(),
          startTime: signedStruct.startTime.toString(),
          endTime: signedStruct.endTime.toString(),
          expiration: signedStruct.expiration.toString(),
          nonce: signedStruct.nonce.toString(),
        },
      };
      const signature = (await window.ethereum.request({
        method: "eth_signTypedData_v4",
        params: [wallet.address, JSON.stringify(typedData)],
      })) as `0x${string}`;
      const digest = hashTypedData({
        domain: { ...PROVIDER_OFFER_DOMAIN, chainId: DIANA_CONFIG.chainId },
        types: PROVIDER_OFFER_TYPES,
        primaryType: "ProviderOffer",
        message: signedStruct,
      });
      const r = signature.slice(2, 66);
      const s = signature.slice(66, 130);
      const v = signature.slice(130, 132).padStart(64, "0");
      const recoveredHex = await evmRpcCall<string>("eth_call", [
        { to: "0x0000000000000000000000000000000000000001", data: `${digest}${v}${r}${s}` },
        "latest",
      ]);
      const expectedTail = wallet.address.toLowerCase().replace(/^0x/, "");
      if (!recoveredHex || !recoveredHex.toLowerCase().endsWith(expectedTail)) {
        throw new Error(
          `Diana ecrecover (0x01) returned ${recoveredHex || "0x"} instead of ${shortAddr(wallet.address)}. Click Sign EIP-712 Quote again to retry with a fresh nonce.`
        );
      }
      onSignProviderOffer?.(`${offer.providerId}:${offer.slotId}`, {
        offer: signedStruct,
        signature,
      });
    } catch (err) {
      setSignError(err instanceof Error ? err.message : "Failed to sign offer.");
    } finally {
      setSigningProviderId(null);
    }
  };

  const runNativeStep = async (
    step: string,
    buildMsg: (sender: string) => { typeUrl: string; value: Uint8Array },
    gas = "1000000",
    feeUqor = "110000"
  ) => {
    setNativeBusy(step);
    setNativeError(null);
    try {
      const sender = nativeAddr ?? (await onConnectNative());
      if (!sender) {
        setNativeError("Connect QoreX Native in the top navbar first.");
        return;
      }
      const hash = await broadcastQoreXNative({
        messages: [buildMsg(sender)],
        gas,
        feeUqor,
      });
      setNativeTxHash(hash);
      setCompletedSteps((prev) => ({ ...prev, [step]: true }));
    } catch (err) {
      setNativeError(err instanceof Error ? err.message : `${step} failed.`);
    } finally {
      setNativeBusy(null);
    }
  };

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">
            Native CosmWasm Registry · Code ID {DIANA_CONFIG.codeId}
          </p>
          <h1 className="t-h2 mt-2 text-foreground">
            Provider collateral, staking eligibility, and slot inventory
          </h1>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            Contract: {DIANA_CONFIG.registryAddress}
          </p>
        </div>
        <StatusBadge
          status="eligible"
          statuses={{
            eligible: {
              label: liveConfig ? "Live Diana Registry" : "Connecting to Diana",
              color: "#0d9488",
              icon: "dot",
            },
          }}
          size="md"
        />
      </div>

      {liveConfig && (
        <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4 font-mono text-[12px] sm:grid-cols-4">
          <div>
            <span className="text-muted-foreground">Min Stake</span>
            <p className="mt-1 font-semibold text-foreground">
              {Number(liveConfig.minimum_stake_uqor).toLocaleString()} uQOR
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Bond / Unit</span>
            <p className="mt-1 font-semibold text-foreground">
              {Number(liveConfig.bond_per_unit_uqor).toLocaleString()} uQOR
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Breach Penalty</span>
            <p className="mt-1 font-semibold text-foreground">
              {(liveConfig.breach_penalty_bps / 100).toFixed(1)}%
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Authorized Escrow</span>
            <p className="mt-1 font-semibold text-foreground">
              {shortAddr(liveConfig.authorized_escrow, 8, 6)}
            </p>
          </div>
        </div>
      )}

      {/* Bond KPIs */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] font-medium text-muted-foreground">
            Available Service Bond
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {totalBondAvailable.toLocaleString()} uQOR
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Liquid uQOR collateral backing active provider slots
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] font-medium text-muted-foreground">
            Locked Job Bond
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {totalBondLocked.toLocaleString()} uQOR
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Escrowed in CosmWasm until monitor settlement or timeout
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] font-medium text-muted-foreground">
            Slashed for SLA Breach
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {totalBondSlashed.toLocaleString()} uQOR
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Penalty deducted on failed delivery terms
          </p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Active Slot SplitBars */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {offers.map((offer) => {
            const reserved = offer.totalUnits - offer.availableUnits;
            return (
              <div
                key={offer.id}
                className="rounded-xl border border-border bg-card p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">
                        {offer.archetype} · {offer.providerId}
                      </span>
                      <span className="font-mono text-[13px] text-muted-foreground">
                        {offer.slotId}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {offer.pricePerUnitFusd.toFixed(2)} fUSD/unit · p95{" "}
                      {offer.p95LatencyMs} ms · Free bond{" "}
                      {offer.bondAvailableUqor.toLocaleString()} uQOR
                    </p>
                  </div>
                  <span className="font-mono text-[13px] font-medium tabular text-foreground">
                    {offer.availableUnits} / {offer.totalUnits} u free
                  </span>
                </div>

                <SplitBar
                  title="Slot Allocation"
                  total={offer.totalUnits}
                  showList={false}
                  className="max-w-none"
                  items={[
                    {
                      label: "Reserved",
                      value: reserved,
                      color: offer.accent,
                    },
                  ]}
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  {(() => {
                    const signed =
                      preSignedOffers?.[`${offer.providerId}:${offer.slotId}`] ??
                      preSignedOffers?.[offer.providerId];
                    return (
                      <>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {signed
                            ? `Signed EIP-712 quote (${shortAddr(signed.offer.providerPayout)}) · Ready in Buyer`
                            : "Sign quote as Provider wallet, then switch to Buyer wallet"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSignOfferForProvider(offer)}
                          disabled={signingProviderId !== null}
                          className="btn-secondary h-8 px-3 text-[12px]"
                        >
                          {signed && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                          {signingProviderId === offer.providerId
                            ? "Signing…"
                            : signed
                              ? "Re-sign EIP-712 Quote"
                              : "Sign EIP-712 Quote"}
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            );
          })}
          {signError && (
            <p className="font-mono text-[12px] text-destructive">{signError}</p>
          )}
        </div>

        {/* Right: Publish Capacity Slot */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handlePublish}
            className="rounded-xl border border-border bg-card p-6"
          >
            <p className="t-label text-muted-foreground">Capacity Offer Builder</p>
            <h2 className="t-h3 mt-1 text-foreground">
              Add Capacity Offer
            </h2>
            <p className="mt-1.5 text-[14px] text-muted-foreground">
              Configure slot capacity, SLA latency target, and uQOR bond coverage for buyers.
            </p>

            <div className="mt-5 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Provider ID
                </span>
                <input
                  type="text"
                  value={providerId}
                  onChange={(e) => setProviderId(e.target.value)}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Slot ID
                </span>
                <input
                  type="text"
                  value={slotId}
                  onChange={(e) => setSlotId(e.target.value)}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    Total Units
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    value={totalUnits}
                    onChange={(e) => setTotalUnits(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    Price (fUSD/unit)
                  </span>
                  <input
                    type="number"
                    min={0.05}
                    max={10}
                    step={0.01}
                    value={pricePerUnit}
                    onChange={(e) => setPricePerUnit(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    p95 Latency (ms)
                  </span>
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    step={10}
                    value={p95LatencyMs}
                    onChange={(e) => setP95LatencyMs(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    Bond (uQOR)
                  </span>
                  <input
                    type="number"
                    min={10000}
                    step={10000}
                    value={bondAvailable}
                    onChange={(e) => setBondAvailable(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>
              </div>

              <div className="mt-4 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="t-label text-primary">
                    Step 2 · Publish On-Chain (QoreX PQC)
                  </p>
                  {nativeAddr ? (
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      {shortAddr(nativeAddr, 8, 5)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onConnectNative}
                      disabled={!getQoreXNative()}
                      className="font-mono text-[11px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {getQoreXNative() ? "Connect QoreX PQC" : "QoreX Native unavailable"}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  Run 1 → 4 in order with your Provider QoreX account, then add the offer below.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={nativeBusy !== null || !getQoreXNative()}
                    onClick={() =>
                      runNativeStep(
                        "delegate",
                        (sender) => ({
                          typeUrl: "/cosmos.staking.v1beta1.MsgDelegate",
                          value: encodeMsgDelegate({
                            delegatorAddress: sender,
                            validatorAddress: "qorvaloper1gyvjym2qmf4fckpn68ehkwj9yr30eelpuxdx0y",
                            denom: "uqor",
                            amount: "1100000",
                          }),
                        }),
                        "300000",
                        "35000"
                      )
                    }
                    className="btn-secondary h-9 justify-between px-2.5 text-[12px] disabled:opacity-50"
                  >
                    <span>{nativeBusy === "delegate" ? "Delegating…" : "1. Delegate 1.1 QOR"}</span>
                    {completedSteps.delegate && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                  </button>

                  <button
                    type="button"
                    disabled={nativeBusy !== null || !getQoreXNative()}
                    onClick={() =>
                      runNativeStep("register", (sender) => ({
                        typeUrl: "/cosmwasm.wasm.v1.MsgExecuteContract",
                        value: encodeMsgExecuteContract({
                          sender,
                          contract: DIANA_CONFIG.registryAddress,
                          msg: {
                            register_provider: {
                              provider_id: providerId.trim(),
                              service_profile: "gpu-inference-v1",
                              endpoint_manifest_hash:
                                "0x2222222222222222222222222222222222222222222222222222222222222222",
                              evm_payout_address:
                                wallet.address ?? "0x4bC53297B0a13697EEB8e0Cc33571013CBA64c7C",
                            },
                          },
                        }),
                      }))
                    }
                    className="btn-secondary h-9 justify-between px-2.5 text-[12px] disabled:opacity-50"
                  >
                    <span>{nativeBusy === "register" ? "Registering…" : "2. Register Provider"}</span>
                    {completedSteps.register && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                  </button>

                  <button
                    type="button"
                    disabled={nativeBusy !== null || !getQoreXNative()}
                    onClick={() =>
                      runNativeStep("bond", (sender) => ({
                        typeUrl: "/cosmwasm.wasm.v1.MsgExecuteContract",
                        value: encodeMsgExecuteContract({
                          sender,
                          contract: DIANA_CONFIG.registryAddress,
                          msg: { deposit_bond: {} },
                          funds: [{ denom: "uqor", amount: String(bondAvailable) }],
                        }),
                      }))
                    }
                    className="btn-secondary h-9 justify-between px-2.5 text-[12px] disabled:opacity-50"
                  >
                    <span>{nativeBusy === "bond" ? "Depositing…" : "3. Deposit Bond"}</span>
                    {completedSteps.bond && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                  </button>

                  <button
                    type="button"
                    disabled={nativeBusy !== null || !getQoreXNative()}
                    onClick={() => {
                      const now = Math.floor(Date.now() / 1000);
                      runNativeStep("slot", (sender) => ({
                        typeUrl: "/cosmwasm.wasm.v1.MsgExecuteContract",
                        value: encodeMsgExecuteContract({
                          sender,
                          contract: DIANA_CONFIG.registryAddress,
                          msg: {
                            publish_slot: {
                              slot_id: slotId.trim(),
                              service_type: "invoice-extraction-v1",
                              start_time: now - 60,
                              end_time: now + 86400,
                              total_units: String(totalUnits),
                              terms_hash:
                                "0xbbbb22222222222222222222222222222222222222222222222222222222bbbb",
                            },
                          },
                        }),
                      }));
                    }}
                    className="btn-secondary h-9 justify-between px-2.5 text-[12px] disabled:opacity-50"
                  >
                    <span>{nativeBusy === "slot" ? "Publishing…" : "4. Publish Slot"}</span>
                    {completedSteps.slot && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                  </button>
                </div>

                {nativeTxHash && (
                  <p className="mt-2 break-all font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    Native PQC Tx: {nativeTxHash}
                  </p>
                )}
                {nativeError && (
                  <p className="mt-2 font-mono text-[11px] text-destructive">
                    {nativeError}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-primary mt-3 w-full">
                <Plus className="size-4" />
                Step 3 · Add Offer to Marketplace
              </button>
              {publishNotice && (
                <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {publishNotice}
                </p>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
