import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, RefreshCw, ShieldAlert, Wallet } from "lucide-react";
import { decodeFunctionResult, encodeFunctionData, keccak256, parseUnits, toHex } from "viem";
import type { DianaWalletState } from "@/hooks/useDianaWallet";
import { DIANA_CONFIG, evmRpcCall, formatUnits, queryCosmWasmSmart, shortAddr, waitForEvmReceipt } from "@/lib/diana";
import {
  ERC20_ABI,
  ESCROW_ABI,
  JOB_STATE_LABELS,
  PROVIDER_OFFER_DOMAIN,
  PROVIDER_OFFER_TYPES,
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

export function LiveDianaEscrowPanel({
  wallet,
  providerId,
  slotId,
  units,
  pricePerUnitFusd,
  minSuccessBps,
  maxP95Ms,
  termsHash,
  slotTermsHash,
}: LiveDianaEscrowPanelProps) {
  const [signedOffer, setSignedOffer] = useState<{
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
  } | null>(null);
  const [createdJobId, setCreatedJobId] = useState<`0x${string}` | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [onChainJobs, setOnChainJobs] = useState<OnChainJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  const priceRaw = parseUnits(pricePerUnitFusd.toFixed(6), 6);
  const totalEscrowRaw = priceRaw * BigInt(Math.max(0, units));
  const needsApproval = wallet.fusdAllowanceRaw < totalEscrowRaw;

  const fetchOnChainJobs = useCallback(async () => {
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
    } catch {
      // Non-fatal if RPC is momentarily unavailable
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    fetchOnChainJobs();
  }, [fetchOnChainJobs]);

  const handleSignOffer = async () => {
    if (!wallet.address || !window.ethereum) {
      setTxError("Connect your QoreX or MetaMask wallet first.");
      return;
    }
    setBusyStep("sign");
    setTxError(null);
    try {
      if (!wallet.isDianaChain) await wallet.switchToDiana();
      const now = BigInt(Math.floor(Date.now() / 1000));
      let startTime = now - 30n;
      let endTime = now + 3600n;
      let resolvedSlotTerms = (slotTermsHash.startsWith("0x")
        ? slotTermsHash
        : `0x${slotTermsHash}`) as `0x${string}`;
      try {
        const slotResp = await queryCosmWasmSmart<{
          slot: { start_time: number; end_time: number; terms_hash: string };
        }>({ slot: { provider_id: providerId, slot_id: slotId } });
        if (slotResp?.slot) {
          startTime = BigInt(slotResp.slot.start_time);
          endTime = BigInt(slotResp.slot.end_time);
          resolvedSlotTerms = (slotResp.slot.terms_hash.startsWith("0x")
            ? slotResp.slot.terms_hash
            : `0x${slotResp.slot.terms_hash}`) as `0x${string}`;
        }
      } catch {
        // Fallback to local offer bounds if slot is not yet published
      }
      const offer = {
        providerId,
        slotId,
        providerPayout: wallet.address as `0x${string}`,
        pricePerUnit: priceRaw,
        maxUnits: Math.max(units, 1),
        termsHash: (termsHash.startsWith("0x") ? termsHash : `0x${termsHash}`) as `0x${string}`,
        slotTermsHash: resolvedSlotTerms,
        startTime,
        endTime,
        minSuccessBps,
        maxP95LatencyMs: maxP95Ms,
        expiration: now + 1800n,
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
        domain: {
          ...PROVIDER_OFFER_DOMAIN,
          chainId: DIANA_CONFIG.chainId,
        },
        message: {
          ...offer,
          pricePerUnit: offer.pricePerUnit.toString(),
          startTime: offer.startTime.toString(),
          endTime: offer.endTime.toString(),
          expiration: offer.expiration.toString(),
          nonce: offer.nonce.toString(),
        },
      };
      const sig = (await window.ethereum.request({
        method: "eth_signTypedData_v4",
        params: [wallet.address, JSON.stringify(typedData)],
      })) as `0x${string}`;
      setSignedOffer({ offer, signature: sig });
      setCreatedJobId(null);
    } catch (err) {
      setTxError(err instanceof Error ? err.message : "EIP-712 signing failed.");
    } finally {
      setBusyStep(null);
    }
  };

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
      setTxError(err instanceof Error ? err.message : "fUSD approval failed.");
    } finally {
      setBusyStep(null);
    }
  };

  const handleCreateRequest = async () => {
    if (!signedOffer || !wallet.address) return;
    setBusyStep("create");
    setTxError(null);
    try {
      const salt = keccak256(toHex(`qorelease-${Date.now()}`));
      const request = {
        salt,
        termsHash: signedOffer.offer.termsHash,
        slotTermsHash: signedOffer.offer.slotTermsHash,
        providerId: signedOffer.offer.providerId,
        slotId: signedOffer.offer.slotId,
        startTime: signedOffer.offer.startTime,
        endTime: signedOffer.offer.endTime,
        units: Math.max(1, units),
        pricePerUnit: signedOffer.offer.pricePerUnit,
        minSuccessBps: signedOffer.offer.minSuccessBps,
        maxP95LatencyMs: signedOffer.offer.maxP95LatencyMs,
      };
      const data = encodeFunctionData({
        abi: ESCROW_ABI,
        functionName: "createRequest",
        args: [request, signedOffer.offer, signedOffer.signature],
      });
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
      await fetchOnChainJobs();
    } catch (err) {
      setTxError(err instanceof Error ? err.message : "createRequest failed.");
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
      setCreatedJobId(jobId);
      await wallet.refreshBalances();
      await fetchOnChainJobs();
    } catch (err) {
      setTxError(err instanceof Error ? err.message : "acceptOffer failed.");
    } finally {
      setBusyStep(null);
    }
  };

  const latestCreatedJob = onChainJobs.find((j) => j.state === 1);

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="t-label text-primary">Live Diana 9800 Execution</p>
          <h2 className="t-h3 mt-1 text-foreground">
            Wallet-Signed Cross-VM Escrow ({shortAddr(DIANA_CONFIG.escrowAddress)})
          </h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Execute real fUSD approval, EIP-712 offer acceptance, and atomic 0x0901 Cross-VM reservation on Diana testnet.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchOnChainJobs}
          disabled={loadingJobs}
          className="btn-secondary h-8 px-3 text-[12px]"
        >
          <RefreshCw className={`size-3.5 ${loadingJobs ? "animate-spin" : ""}`} />
          Refresh Chain
        </button>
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
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-[12px] text-foreground">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
              <div>
                <p className="font-medium">PQC EVM Window Not Detected for {shortAddr(wallet.qorAddress)}</p>
                <p className="mt-0.5 text-muted-foreground">
                  Diana requires an active PQC EVM authorization window to admit EVM transactions. Open one via{" "}
                  <code className="font-mono text-foreground">qorechaind tx pqc open-evm-window</code> if your tx is rejected.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={handleSignOffer}
              disabled={busyStep !== null}
              className="btn-secondary justify-between px-3.5 py-2.5 text-left text-[13px]"
            >
              <span>1. Sign EIP-712 Offer</span>
              {signedOffer && <CheckCircle2 className="size-4 text-emerald-500" />}
            </button>

            <button
              type="button"
              onClick={handleApproveFusd}
              disabled={busyStep !== null || !needsApproval}
              className="btn-secondary justify-between px-3.5 py-2.5 text-left text-[13px]"
            >
              <span>2. Approve {formatUnits(totalEscrowRaw, 6, 2)} fUSD</span>
              {!needsApproval && <CheckCircle2 className="size-4 text-emerald-500" />}
            </button>

            <button
              type="button"
              onClick={handleCreateRequest}
              disabled={busyStep !== null || !signedOffer}
              className="btn-secondary justify-between px-3.5 py-2.5 text-left text-[13px]"
            >
              <span>3. Create Compute Order</span>
              {latestCreatedJob && <CheckCircle2 className="size-4 text-emerald-500" />}
            </button>

            <button
              type="button"
              onClick={() => latestCreatedJob && handleAcceptOffer(latestCreatedJob.jobId)}
              disabled={
                busyStep !== null ||
                !latestCreatedJob ||
                !wallet.readiness.allowlisted
              }
              title={
                wallet.readiness.allowlisted
                  ? "Executes atomic fUSD escrow + 0x0901 CosmWasm Reserve"
                  : "Waiting for bridge allowlist"
              }
              className="btn-primary justify-between px-3.5 py-2.5 text-left text-[13px] disabled:opacity-50"
            >
              <span>
                {wallet.readiness.allowlisted
                  ? "4. Lock Escrow & Reserve"
                  : "4. Bridge Pending"}
              </span>
              {createdJobId && <CheckCircle2 className="size-4" />}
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
        </div>
      )}

      {onChainJobs.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <p className="t-label text-muted-foreground">Live Compute Orders (Diana 9800)</p>
          <div className="mt-3 flex flex-col gap-2">
            {onChainJobs.map((j) => (
              <div
                key={j.jobId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background px-3.5 py-2.5 font-mono text-[12px]"
              >
                <span className="text-foreground">{shortAddr(j.jobId, 10, 6)}</span>
                <span className="text-muted-foreground">{j.units} u</span>
                <span className="text-foreground">{formatUnits(j.totalEscrow, 6, 2)} fUSD</span>
                <span className="rounded bg-secondary px-2 py-0.5 text-foreground">
                  {JOB_STATE_LABELS[j.state] ?? "Unknown"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
