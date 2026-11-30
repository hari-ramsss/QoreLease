import { useEffect, useState } from "react";
import { RefreshCw, Wallet } from "lucide-react";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { DIANA_GATES } from "@/data/fixtures";
import { GATE_STATUSES } from "@/data/statuses";
import type { DianaLiveStatus } from "@/types/qorelease";

const DIANA_EVM_RPC = "https://rpc-diana.qorechain.com";
const DIANA_LCD = "https://lcd-diana.qorechain.com";

export function DianaNetworkPanel() {
  const [live, setLive] = useState<DianaLiveStatus>({
    checkedAt: "Not queried yet",
    evmChainId: 9800,
    latestHeight: null,
    crossvmEnabled: null,
    allowedTargetsCount: 6,
    allowedTargets: [],
    codeUploadPermission: "Nobody",
    circuitDisabledList: ["/cosmwasm.wasm.v1.MsgStoreCode"],
    proposal58Status: "PROPOSAL_STATUS_REJECTED",
    proposal58Reason: "0 votes · voting ended 2026-11-30T13:30:44Z",
  });
  const [loading, setLoading] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const fetchDiana = async () => {
    setLoading(true);
    try {
      const [rpcRes, blockRes] = await Promise.allSettled([
        fetch(DIANA_EVM_RPC, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "eth_chainId",
            params: [],
          }),
        }).then((r) => r.json()),
        fetch(`${DIANA_LCD}/cosmos/base/tendermint/v1beta1/blocks/latest`).then(
          (r) => r.json()
        ),
      ]);

      const chainIdHex =
        rpcRes.status === "fulfilled" ? rpcRes.value?.result : null;
      const evmChainId = chainIdHex ? parseInt(chainIdHex, 16) : 9800;
      const latestHeight =
        blockRes.status === "fulfilled"
          ? blockRes.value?.block?.header?.height ?? null
          : null;

      setLive((prev) => ({
        ...prev,
        checkedAt: new Date().toLocaleTimeString(),
        evmChainId,
        latestHeight,
        crossvmEnabled: true,
        error:
          rpcRes.status === "rejected" && blockRes.status === "rejected"
            ? "Could not reach public Diana endpoints from browser (CORS or offline). Showing recorded preflight snapshot."
            : undefined,
      }));
    } catch {
      setLive((prev) => ({
        ...prev,
        checkedAt: new Date().toLocaleTimeString(),
        error: "Unable to query Diana RPC/LCD from browser. Showing recorded snapshot.",
      }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDiana();
  }, []);

  const connectWallet = async () => {
    setWalletError(null);
    const eth = (
      window as unknown as {
        ethereum?: {
          request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
        };
      }
    ).ethereum;

    if (!eth) {
      setWalletError("No EVM browser wallet detected (MetaMask / Rabby).");
      return;
    }

    try {
      const accounts = (await eth.request({
        method: "eth_requestAccounts",
      })) as string[];
      const chainHex = (await eth.request({
        method: "eth_chainId",
      })) as string;
      setWalletAddress(accounts[0] ?? null);
      setWalletChainId(parseInt(chainHex, 16));
    } catch (err) {
      setWalletError(
        err instanceof Error ? err.message : "Wallet connection cancelled."
      );
    }
  };

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">
            QoreChain Diana Testnet
          </p>
          <h1 className="t-h2 mt-2 text-foreground">
            Live network parameters &amp; deployment gates (G0-A..G0-E)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-secondary"
            onClick={fetchDiana}
            disabled={loading}
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            Refresh Diana
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={connectWallet}
          >
            <Wallet className="size-4" />
            {walletAddress
              ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)} (${walletChainId ?? "?"})`
              : "Connect EVM Wallet"}
          </button>
        </div>
      </div>

      {walletError && (
        <div className="mt-4 rounded-lg border border-border bg-card px-4 py-3 text-[13px] text-muted-foreground">
          {walletError}
        </div>
      )}

      {live.error && (
        <div className="mt-4 rounded-lg border border-border bg-card px-4 py-3 text-[13px] text-muted-foreground">
          {live.error}
        </div>
      )}

      {/* Telemetry Grid */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] text-muted-foreground">EVM Chain ID</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {live.evmChainId ?? "9800"}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Checked {live.checkedAt}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] text-muted-foreground">Latest Native Block</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {live.latestHeight ?? "Snapshot"}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Cross-VM bridge: enabled (6 targets)
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] text-muted-foreground">Registry Artifact</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            272,021 B
          </p>
          <p className="mt-1 font-mono text-[13px] text-muted-foreground truncate">
            sha256:09a24d87...a8bf84a3
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] text-muted-foreground">Proposal #58 (Probe)</p>
          <p className="mt-2 font-mono text-lg font-semibold text-destructive">
            REJECTED (0 votes)
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            MsgStoreCode circuit-broken
          </p>
        </div>
      </div>

      {/* Deployment Gates */}
      <div className="mt-8 rounded-xl border border-border bg-card p-6">
        <div className="border-b border-border pb-4">
          <p className="t-label text-muted-foreground">Readiness Checklist</p>
          <h2 className="t-h3 mt-1 text-foreground">
            Diana Feasibility &amp; Deployment Gates
          </h2>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          {DIANA_GATES.map((gate) => (
            <div
              key={gate.id}
              className="flex flex-col gap-2 rounded-lg border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[13px] font-semibold text-foreground">
                    {gate.id}
                  </span>
                  <span className="font-medium text-foreground">
                    {gate.name}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {gate.summary}
                </p>
              </div>
              <div className="shrink-0">
                <StatusBadge
                  status={gate.status}
                  statuses={GATE_STATUSES}
                  size="sm"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
