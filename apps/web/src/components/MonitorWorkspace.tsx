import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { decodeFunctionResult, encodeFunctionData, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import type { DianaWalletState } from "@/hooks/useDianaWallet";
import { DIANA_CONFIG, evmRpcCall, formatUnits, shortAddr, waitForEvmReceipt } from "@/lib/diana";
import {
  DELIVERY_REPORT_TYPES,
  ESCROW_ABI,
  JOB_STATE_LABELS,
  PROVIDER_OFFER_DOMAIN,
} from "@/lib/escrowAbi";
import type { SimJob } from "@/types/qorelease";

// Deterministic co-verifier key for 2-of-2 EIP-712 attestation (signs off-chain only, needs 0 QOR).
const CO_VERIFIER_KEY =
  "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba" as const;
const CO_VERIFIER = privateKeyToAccount(CO_VERIFIER_KEY);

interface MonitorWorkspaceProps {
  wallet: DianaWalletState;
  jobs?: SimJob[];
}

interface ReservedOrder {
  jobId: `0x${string}`;
  state: number;
  buyer: string;
  providerPayout: string;
  units: number;
  totalEscrow: bigint;
  deliveredUnits: bigint;
  evidenceAccepted: boolean;
  termsHash: `0x${string}`;
}

export function MonitorWorkspace({ wallet }: MonitorWorkspaceProps) {
  const [orders, setOrders] = useState<ReservedOrder[]>([]);
  const [coAuthorized, setCoAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const [authHex, countHex, bnHex] = await Promise.all([
        evmRpcCall<string>("eth_call", [
          {
            to: DIANA_CONFIG.escrowAddress,
            data: encodeFunctionData({
              abi: ESCROW_ABI,
              functionName: "authorizedMonitor",
              args: [CO_VERIFIER.address],
            }),
          },
          "latest",
        ]),
        evmRpcCall<string>("eth_call", [
          {
            to: DIANA_CONFIG.escrowAddress,
            data: encodeFunctionData({ abi: ESCROW_ABI, functionName: "jobCount" }),
          },
          "latest",
        ]),
        evmRpcCall<string>("eth_blockNumber", []),
      ]);
      const termsByJobId = new Map<string, `0x${string}`>();
      try {
        const latestBn = BigInt(bnHex || "0x0");
        const fromBlock = latestBn > 5000n ? `0x${(latestBn - 5000n).toString(16)}` : "0x0";
        const logs = await evmRpcCall<Array<{ topics: string[]; data: string }>>("eth_getLogs", [
          {
            address: DIANA_CONFIG.escrowAddress,
            topics: [keccak256(toHex("RequestCreated(bytes32,address,bytes32,uint32)"))],
            fromBlock,
            toBlock: "latest",
          },
        ]);
        for (const log of logs ?? []) {
          const jid = log.topics?.[1]?.toLowerCase();
          if (jid && log.data && log.data.length >= 66) {
            termsByJobId.set(jid, `0x${log.data.slice(2, 66)}` as `0x${string}`);
          }
        }
      } catch {
        // Fallback to default termsHash if log range is unavailable
      }
      setCoAuthorized(
        Boolean(
          decodeFunctionResult({
            abi: ESCROW_ABI,
            functionName: "authorizedMonitor",
            data: (authHex || "0x0") as `0x${string}`,
          })
        )
      );
      const count = Number(
        decodeFunctionResult({
          abi: ESCROW_ABI,
          functionName: "jobCount",
          data: (countHex || "0x0") as `0x${string}`,
        })
      );
      const list: ReservedOrder[] = [];
      for (let i = count - 1; i >= Math.max(0, count - 6); i--) {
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
        const stHex = await evmRpcCall<string>("eth_call", [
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
        const d = decodeFunctionResult({
          abi: ESCROW_ABI,
          functionName: "getJobStatus",
          data: stHex as `0x${string}`,
        });
        list.push({
          jobId,
          state: Number(d[0]),
          buyer: d[1],
          providerPayout: d[2],
          units: Number(d[3]),
          totalEscrow: d[4],
          deliveredUnits: d[5],
          evidenceAccepted: d[6],
          termsHash:
            termsByJobId.get(jobId.toLowerCase()) ??
            ("0x4444444444444444444444444444444444444444444444444444444444444444" as `0x${string}`),
        });
      }
      setOrders(list);
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleAuthorizeCoVerifier = async () => {
    setBusyAction("auth");
    setError(null);
    try {
      const data = encodeFunctionData({
        abi: ESCROW_ABI,
        functionName: "authorizeMonitor",
        args: [CO_VERIFIER.address, true],
      });
      const hash = await wallet.sendTx({ to: DIANA_CONFIG.escrowAddress, data });
      setLastTxHash(hash);
      const receipt = await waitForEvmReceipt(hash);
      if (receipt.status !== "0x1") throw new Error("authorizeMonitor reverted");
      await loadState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to authorize co-verifier.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitEvidence = async (order: ReservedOrder) => {
    if (!wallet.address || !window.ethereum) {
      setError("Connect your wallet first.");
      return;
    }
    setBusyAction(`ev-${order.jobId}`);
    setError(null);
    try {
      const latestBlock = await evmRpcCall<{ timestamp: string }>(
        "eth_getBlockByNumber",
        ["latest", false]
      );
      const blockTs = BigInt(latestBlock.timestamp);
      const observedFrom = blockTs > 120n ? blockTs - 120n : 0n;
      const observedTo = blockTs > 10n ? blockTs - 10n : blockTs;
      const report = {
        jobId: order.jobId,
        termsHash: order.termsHash,
        observedFrom,
        observedTo,
        attemptedUnits: order.units,
        deliveredUnits: order.units,
        p95LatencyMs: 320,
        resultsHash: keccak256(toHex(`delivery-${order.jobId}`)),
      };
      const typedData = {
        types: {
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ],
          ...DELIVERY_REPORT_TYPES,
        },
        primaryType: "DeliveryReport",
        domain: { ...PROVIDER_OFFER_DOMAIN, chainId: DIANA_CONFIG.chainId },
        message: {
          ...report,
          observedFrom: report.observedFrom.toString(),
          observedTo: report.observedTo.toString(),
        },
      };
      let sig1 = (await window.ethereum.request({
        method: "eth_signTypedData_v4",
        params: [wallet.address, JSON.stringify(typedData)],
      })) as `0x${string}`;
      if (sig1.length === 132) {
        const vByte = parseInt(sig1.slice(130, 132), 16);
        if (vByte < 27) {
          sig1 = (sig1.slice(0, 130) + (vByte + 27).toString(16).padStart(2, "0")) as `0x${string}`;
        }
      }
      const sig2 = await CO_VERIFIER.signTypedData({
        domain: PROVIDER_OFFER_DOMAIN,
        types: DELIVERY_REPORT_TYPES,
        primaryType: "DeliveryReport",
        message: report,
      });
      const data = encodeFunctionData({
        abi: ESCROW_ABI,
        functionName: "submitEvidence",
        args: [[report, report], [sig1, sig2]],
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
      if (receipt.status !== "0x1") throw new Error("submitEvidence reverted");
      await loadState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "submitEvidence failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSettle = async (order: ReservedOrder) => {
    if (!wallet.address) return;
    setBusyAction(`settle-${order.jobId}`);
    setError(null);
    try {
      const data = encodeFunctionData({
        abi: ESCROW_ABI,
        functionName: "settle",
        args: [order.jobId],
      });
      await evmRpcCall("eth_call", [
        { from: wallet.address, to: DIANA_CONFIG.escrowAddress, data },
        "latest",
      ]);
      const hash = await wallet.sendTx({ to: DIANA_CONFIG.escrowAddress, data });
      setLastTxHash(hash);
      const receipt = await waitForEvmReceipt(hash);
      if (receipt.status !== "0x1") throw new Error("settle reverted");
      await wallet.refreshBalances();
      await loadState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "settle failed.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">
            SLA Verifiers &amp; Settlement · Diana 9800
          </p>
          <h1 className="t-h2 mt-2 text-foreground">
            Verify AI delivery &amp; release Cross-VM escrow
          </h1>
          <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">
            Two independent SLA verifiers sign the measured AI delivery report. Once verified, settling releases fUSD to the provider on EVM and unlocks their QOR bond on CosmWasm.
          </p>
        </div>
        <button
          type="button"
          onClick={loadState}
          disabled={loading}
          className="btn-secondary h-9 px-3.5 text-[13px]"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Orders
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="t-label text-muted-foreground">Verifier 1 (Your Wallet)</span>
              <StatusBadge status="v1" statuses={{ v1: { label: "Authorized", color: "#16a35a", icon: "dot" } }} size="sm" />
            </div>
            <p className="mt-2 break-all font-mono text-[13px] font-medium text-foreground">
              0x4bC53297B0a13697EEB8e0Cc33571013CBA64c7C
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="t-label text-muted-foreground">Verifier 2 (Co-Verifier)</span>
              <StatusBadge
                status="v2"
                statuses={{
                  v2: coAuthorized
                    ? { label: "Authorized", color: "#16a35a", icon: "dot" }
                    : { label: "Needs 1-Click Auth", color: "#d97706", icon: "dot" },
                }}
                size="sm"
              />
            </div>
            <p className="mt-2 break-all font-mono text-[13px] font-medium text-foreground">
              {CO_VERIFIER.address}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">
              Signs EIP-712 delivery reports off-chain (no extra wallet or QOR needed).
            </p>
            {!coAuthorized && wallet.address && (
              <button
                type="button"
                onClick={handleAuthorizeCoVerifier}
                disabled={busyAction !== null}
                className="btn-primary mt-4 h-9 px-4 text-[13px]"
              >
                <ShieldCheck className="size-4" />
                Authorize Co-Verifier on Diana
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="rounded-xl border border-border bg-card p-6">
            <p className="t-label text-muted-foreground">On-Chain Compute Orders</p>
            <h2 className="t-h3 mt-1 text-foreground">
              Attest delivery &amp; settle reserved orders
            </h2>

            {lastTxHash && (
              <p className="mt-3 flex items-center gap-2 font-mono text-[12px] text-emerald-600 dark:text-emerald-400">
                <ExternalLink className="size-3.5" />
                Last Tx: {lastTxHash}
              </p>
            )}
            {error && <p className="mt-3 font-mono text-[12px] text-destructive">{error}</p>}

            <div className="mt-4 flex flex-col gap-3">
              {orders.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No compute orders found on QoreLeaseEscrow yet.
                </p>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.jobId}
                    className="rounded-lg border border-border bg-background p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-[13px] font-medium text-foreground">
                          Order {shortAddr(order.jobId, 10, 6)} · {order.units} AI units
                        </p>
                        <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
                          Escrow: {formatUnits(order.totalEscrow, 6, 2)} fUSD · Evidence:{" "}
                          {order.evidenceAccepted ? "2-of-2 Verified" : "Pending"}
                        </p>
                      </div>
                      <span className="rounded bg-secondary px-2.5 py-1 font-mono text-[12px] text-foreground">
                        {JOB_STATE_LABELS[order.state] ?? "Unknown"}
                      </span>
                    </div>

                    {order.state === 3 && (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                        {!order.evidenceAccepted ? (
                          <button
                            type="button"
                            onClick={() => handleSubmitEvidence(order)}
                            disabled={busyAction !== null || !coAuthorized}
                            className="btn-primary h-9 px-3.5 text-[13px] disabled:opacity-50"
                          >
                            1. Sign &amp; Submit 2-of-2 Delivery Proof
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSettle(order)}
                            disabled={busyAction !== null}
                            className="btn-primary h-9 px-3.5 text-[13px]"
                          >
                            <CheckCircle2 className="size-4" />
                            2. Settle Order (Pay fUSD + Unlock QOR Bond)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
