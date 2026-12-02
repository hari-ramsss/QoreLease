import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, RefreshCw, ShieldAlert, Wallet } from "lucide-react";
import { decodeFunctionResult, encodeFunctionData, keccak256, parseUnits, toHex } from "viem";
import type { DianaWalletState } from "@/hooks/useDianaWallet";
import { DIANA_CONFIG, evmRpcCall, formatUnits, shortAddr, waitForEvmReceipt } from "@/lib/diana";
import { getQoreXNative, openPqcEvmWindow } from "@/lib/qorexNative";
import {
  ERC20_ABI,
  ESCROW_ABI,
  JOB_STATE_LABELS,
  type SignedProviderOfferPayload,
} from "@/lib/escrowAbi";

interface LiveDianaEscrowPanelProps {
  wallet: DianaWalletState;
  providerId: string;
  slotId: string;
  units: number;
  pricePerUnitFusd: number;
  minSuccessBps: number;
  maxP95Ms: number;
  termsHash: string;
  slotTermsHash: string;
  preSignedOffer?: SignedProviderOfferPayload | null;
  onGoToSettlement?: () => void;
}

interface OnChainJob {
  jobId: `0x${string}`;
  state: number;
  buyer: string;
  providerPayout: string;
  units: number;
  totalEscrow: bigint;
  deliveredUnits: bigint;
  evidenceAccepted: boolean;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return fallback;
}

export function LiveDianaEscrowPanel({
  wallet,
  providerId,
  slotId,
  units,
  pricePerUnitFusd,
  minSuccessBps,
  maxP95Ms,
  termsHash: _termsHash,
  slotTermsHash: _slotTermsHash,
  preSignedOffer,
  onGoToSettlement,
}: LiveDianaEscrowPanelProps) {
  const [selectedJobId, setSelectedJobId] = useState<`0x${string}` | null>(null);
  const [reservedJobId, setReservedJobId] = useState<`0x${string}` | null>(null);
  const [orderScope, setOrderScope] = useState<"mine" | "all">("mine");
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [onChainJobs, setOnChainJobs] = useState<OnChainJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  const priceRaw = parseUnits(pricePerUnitFusd.toFixed(6), 6);
  const totalEscrowRaw = priceRaw * BigInt(Math.max(0, units));
  const needsApproval = wallet.fusdAllowanceRaw < totalEscrowRaw;

  const fetchOnChainJobs = useCallback(async (selectNewestBuyer?: string) => {
    setLoadingJobs(true);
    try {
      const countHex = await evmRpcCall<string>("eth_call", [
        {
          to: DIANA_CONFIG.escrowAddress,
          data: encodeFunctionData({ abi: ESCROW_ABI, functionName: "jobCount" }),
        },
        "latest",
      ]);
      const count = Number(
        decodeFunctionResult({
          abi: ESCROW_ABI,
          functionName: "jobCount",
          data: (countHex || "0x0") as `0x${string}`,
        })
      );
      const start = Math.max(0, count - 6);
      const jobs: OnChainJob[] = [];
      for (let i = count - 1; i >= start; i--) {
        const idHex = await evmRpcCall<string>("eth_call", [
          {
            to: DIANA_CONFIG.escrowAddress,
            data: encodeFunctionData({
              abi: ESCROW_ABI,
              functionName: "jobIdAt",
              args: [BigInt(i)],
            }),
          },
          "latest",
        ]);
        const jobId = decodeFunctionResult({
          abi: ESCROW_ABI,
          functionName: "jobIdAt",
          data: idHex as `0x${string}`,
        });
        const jobHex = await evmRpcCall<string>("eth_call", [
          {
            to: DIANA_CONFIG.escrowAddress,
            data: encodeFunctionData({
              abi: ESCROW_ABI,
              functionName: "getJobStatus",
              args: [jobId],
            }),
          },
          "latest",
        ]);
        const decoded = decodeFunctionResult({
          abi: ESCROW_ABI,
          functionName: "getJobStatus",
          data: jobHex as `0x${string}`,
        });
        jobs.push({
          jobId,
          state: Number(decoded[0]),
          buyer: decoded[1],
          providerPayout: decoded[2],
          units: Number(decoded[3]),
          totalEscrow: decoded[4],
          deliveredUnits: decoded[5],
          evidenceAccepted: decoded[6],
        });
      }
      setOnChainJobs(jobs);
      if (selectNewestBuyer) {
        const newest = jobs.find(
          (j) =>
            j.state === 1 &&
            j.buyer.toLowerCase() === selectNewestBuyer.toLowerCase()
        );
        if (newest) setSelectedJobId(newest.jobId);
      }
    } catch {
      // Non-fatal if RPC is momentarily unavailable
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    fetchOnChainJobs();
  }, [fetchOnChainJobs]);

  const handleApproveFusd = async () => {
    setBusyStep("approve");
    setTxError(null);
    try {
      const data = encodeFunctionData({
        abi: ERC20_ABI,
        functionName: "approve",
        args: [DIANA_CONFIG.escrowAddress, totalEscrowRaw],
      });
      const hash = await wallet.sendTx({ to: DIANA_CONFIG.fusdAddress, data });
      setLastTxHash(hash);
      const receipt = await waitForEvmReceipt(hash);
      if (receipt.status !== "0x1") {
        throw new Error(`fUSD approval reverted on-chain (${hash})`);
      }
      await wallet.refreshBalances();
    } catch (err) {
      setTxError(extractErrorMessage(err, "fUSD approval failed."));
    } finally {
      setBusyStep(null);
    }
  };

  const activeOffer =
    preSignedOffer &&
    preSignedOffer.offer.providerId === providerId &&
    preSignedOffer.offer.slotId === slotId
      ? preSignedOffer
      : null;

  const handleCreateRequest = async () => {
    if (!activeOffer || !wallet.address) return;
    setBusyStep("create");
    setTxError(null);
    try {
      const salt = keccak256(toHex(`qorelease-${Date.now()}`));
      const request = {
        salt,
        termsHash: activeOffer.offer.termsHash,
        slotTermsHash: activeOffer.offer.slotTermsHash,
        providerId: activeOffer.offer.providerId,
        slotId: activeOffer.offer.slotId,
        startTime: activeOffer.offer.startTime,
        endTime: activeOffer.offer.endTime,
        units: Math.max(1, units),
        pricePerUnit: activeOffer.offer.pricePerUnit,
        minSuccessBps: activeOffer.offer.minSuccessBps,
        maxP95LatencyMs: activeOffer.offer.maxP95LatencyMs,
      };
      const data = encodeFunctionData({
        abi: ESCROW_ABI,
        functionName: "createRequest",
        args: [request, activeOffer.offer, activeOffer.signature],
      });
      await evmRpcCall("eth_call", [
        { from: wallet.address, to: DIANA_CONFIG.escrowAddress, data },
        "latest",
      ]);
      const hash = await wallet.sendTx({
        to: DIANA_CONFIG.escrowAddress,
        data,
        gas: "0x7a120",
      });
      setLastTxHash(hash);
      const receipt = await waitForEvmReceipt(hash);
      if (receipt.status !== "0x1") {
        throw new Error(`createRequest reverted on-chain (${hash})`);
      }
      await fetchOnChainJobs(wallet.address);
    } catch (err) {
      setTxError(extractErrorMessage(err, "createRequest failed."));
    } finally {
      setBusyStep(null);
    }
  };

  const handleAcceptOffer = async (jobId: `0x${string}`) => {
    if (!wallet.address) return;
    setBusyStep("accept");
    setTxError(null);
    try {
      const data = encodeFunctionData({
        abi: ESCROW_ABI,
        functionName: "acceptOffer",
        args: [jobId],
      });
      await evmRpcCall("eth_call", [
        { from: wallet.address, to: DIANA_CONFIG.escrowAddress, data },
        "latest",
      ]);
      const hash = await wallet.sendTx({ to: DIANA_CONFIG.escrowAddress, data });
      setLastTxHash(hash);
      const receipt = await waitForEvmReceipt(hash);
      if (receipt.status !== "0x1") {
        throw new Error(`acceptOffer reverted on-chain (${hash})`);
      }
      setReservedJobId(jobId);
      setSelectedJobId(null);
      await wallet.refreshBalances();
      await fetchOnChainJobs();
    } catch (err) {
      setTxError(extractErrorMessage(err, "acceptOffer failed."));
    } finally {
      setBusyStep(null);
    }
  };

  const createdOrders = onChainJobs.filter((j) => j.state === 1);
  const selectedCreatedOrder =
    createdOrders.find((j) => j.jobId === selectedJobId) ?? null;
  const myOrders = wallet.address
    ? onChainJobs.filter(
        (j) => j.buyer.toLowerCase() === wallet.address!.toLowerCase()
      )
    : onChainJobs;
  const visibleOrders = orderScope === "mine" && wallet.address ? myOrders : onChainJobs;

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="t-label text-primary">Live Diana 9800 Execution</p>
          <h2 className="t-h3 mt-1 text-foreground">
            Wallet-Signed Cross-VM Escrow ({shortAddr(DIANA_CONFIG.escrowAddress)})
          </h2>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            {providerId} · {slotId} · {units} u · min {(minSuccessBps / 100).toFixed(1)}% · p95 ≤ {maxP95Ms} ms
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
              activeOffer
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
            }`}
          >
            {activeOffer ? (
              <>
                <CheckCircle2 className="size-3.5" />
                Quote Signed ({shortAddr(activeOffer.offer.providerPayout)})
              </>
            ) : (
              "Sign Quote in Provider tab first"
            )}
          </span>
          <button
            type="button"
            onClick={() => fetchOnChainJobs()}
            disabled={loadingJobs}
            className="btn-secondary h-8 px-3 text-[12px]"
          >
            <RefreshCw className={`size-3.5 ${loadingJobs ? "animate-spin" : ""}`} />
            Refresh Chain
          </button>
        </div>
      </div>

      {!wallet.address ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 p-4">
          <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
            <Wallet className="size-4 text-primary" />
            <span>Connect your QoreX or MetaMask wallet on Diana 9800 to sign live transactions.</span>
          </div>
          <button type="button" onClick={wallet.connect} className="btn-primary h-9 px-4 text-[13px]">
            Connect Wallet
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {!wallet.evmWindow.open && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-[12px] text-foreground">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
                <div>
                  <p className="font-medium">PQC EVM Window Not Detected for {shortAddr(wallet.qorAddress)}</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Diana requires an active PQC EVM window to submit EVM transactions. Select this account in QoreX Wallet and open it here.
                  </p>
                </div>
              </div>
              {getQoreXNative() && (
                <button
                  type="button"
                  disabled={busyStep !== null}
                  onClick={async () => {
                    setBusyStep("pqc-window");
                    setTxError(null);
                    try {
                      const hash = await openPqcEvmWindow(wallet.qorAddress);
                      setLastTxHash(hash);
                      await wallet.refreshBalances();
                    } catch (err) {
                      setTxError(err instanceof Error ? err.message : "Failed to open PQC EVM window.");
                    } finally {
                      setBusyStep(null);
                    }
                  }}
                  className="btn-secondary h-8 shrink-0 px-3 text-[12px]"
                >
                  {busyStep === "pqc-window" ? "Opening…" : "Open PQC Window"}
                </button>
              )}
            </div>
          )}

          {wallet.fusdBalanceRaw < totalEscrowRaw && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-[12px] text-muted-foreground">
              <span>
                Balance <strong className="font-mono text-foreground">{wallet.fusdBalance} fUSD</strong> is below{" "}
                <strong className="font-mono text-foreground">{formatUnits(totalEscrowRaw, 6, 2)} fUSD</strong> needed for this order.
                Switch to your funded account and use <strong className="text-foreground">Send fUSD</strong> in the EVM Wallet menu.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={handleApproveFusd}
              disabled={busyStep !== null || !needsApproval}
              className="btn-secondary justify-between px-3.5 py-2.5 text-left text-[13px]"
            >
              <span>
                {busyStep === "approve"
                  ? "Approving…"
                  : `1. Approve ${formatUnits(totalEscrowRaw, 6, 2)} fUSD`}
              </span>
              {!needsApproval && <CheckCircle2 className="size-4 text-emerald-500" />}
            </button>

            <button
              type="button"
              onClick={handleCreateRequest}
              disabled={busyStep !== null || !activeOffer}
              className="btn-secondary justify-between px-3.5 py-2.5 text-left text-[13px]"
            >
              <span>
                {busyStep === "create"
                  ? "Creating…"
                  : selectedCreatedOrder
                    ? `2. Order Created (${shortAddr(selectedCreatedOrder.jobId, 6, 4)})`
                    : "2. Create Compute Order"}
              </span>
              {selectedCreatedOrder && <CheckCircle2 className="size-4 text-emerald-500" />}
            </button>

            <button
              type="button"
              onClick={() =>
                selectedCreatedOrder && handleAcceptOffer(selectedCreatedOrder.jobId)
              }
              disabled={
                busyStep !== null ||
                !selectedCreatedOrder ||
                !wallet.readiness.allowlisted
              }
              title={
                selectedCreatedOrder
                  ? `Lock escrow & reserve for ${shortAddr(selectedCreatedOrder.jobId, 8, 4)}`
                  : "Create or select a Created order below"
              }
              className="btn-primary justify-between px-3.5 py-2.5 text-left text-[13px] disabled:opacity-50"
            >
              <span>
                {busyStep === "accept"
                  ? "Reserving…"
                  : wallet.readiness.allowlisted
                    ? selectedCreatedOrder
                      ? `3. Lock & Reserve (${shortAddr(selectedCreatedOrder.jobId, 6, 4)})`
                      : "3. Lock Escrow & Reserve"
                    : "3. Bridge Pending"}
              </span>
              {reservedJobId && <CheckCircle2 className="size-4" />}
            </button>
          </div>

          {lastTxHash && (
            <p className="flex items-center gap-2 font-mono text-[12px] text-emerald-600 dark:text-emerald-400">
              <ExternalLink className="size-3.5" />
              Last EVM Tx: {lastTxHash}
            </p>
          )}
          {txError && (
            <p className="font-mono text-[12px] text-destructive">{txError}</p>
          )}
          {(reservedJobId || myOrders.some((j) => j.state === 3)) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-foreground">
                  Escrow locked &amp; capacity reserved on Diana!
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  Next step: Open <span className="font-medium text-foreground">Settlement</span> to submit 2-of-2 delivery proof and settle — paying fUSD to the provider and unlocking their QOR bond.
                </p>
              </div>
              {onGoToSettlement && (
                <button
                  type="button"
                  onClick={onGoToSettlement}
                  className="btn-primary h-9 shrink-0 px-3.5 text-[12px]"
                >
                  Go to Settlement →
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {onChainJobs.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="t-label text-muted-foreground">Live Compute Orders (Diana 9800)</p>
            <div className="flex items-center gap-1 rounded-lg bg-secondary/70 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setOrderScope("mine")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  orderScope === "mine"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                My Orders ({myOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderScope("all")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  orderScope === "all"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All Orders ({onChainJobs.length})
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {visibleOrders.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3.5 py-3 text-[12px] text-muted-foreground">
                No orders yet for {shortAddr(wallet.address ?? "")}. Click{" "}
                <strong className="text-foreground">2. Create Compute Order</strong> above to create one.
              </p>
            ) : (
              visibleOrders.map((j) => {
              const isCreated = j.state === 1;
              const isSelected = selectedCreatedOrder?.jobId === j.jobId;
              return (
                <div
                  key={j.jobId}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 font-mono text-[12px] transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-medium text-foreground">{shortAddr(j.jobId, 10, 6)}</span>
                    <span className="text-muted-foreground">{j.units} u</span>
                    <span className="text-muted-foreground">
                      Buyer {shortAddr(j.buyer)} → Payout {shortAddr(j.providerPayout)}
                    </span>
                    <span className="rounded bg-secondary px-2 py-0.5 text-foreground">
                      {JOB_STATE_LABELS[j.state] ?? "Unknown"}
                    </span>
                  </div>

                  {isCreated && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(j.jobId)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground hover:bg-secondary"
                        }`}
                      >
                        {isSelected ? "Selected" : "Select"}
                      </button>
                      <button
                        type="button"
                        disabled={busyStep !== null || !wallet.readiness.allowlisted}
                        onClick={() => {
                          setSelectedJobId(j.jobId);
                          handleAcceptOffer(j.jobId);
                        }}
                        className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        Lock &amp; Reserve
                      </button>
                    </div>
                  )}
                </div>
              );
            }))}
          </div>
        </div>
      )}
    </div>
  );
}
