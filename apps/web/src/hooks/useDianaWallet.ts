import { useCallback, useEffect, useState } from "react";
import {
  type BridgeReadiness,
  DIANA_CONFIG,
  type EvmWindowStatus,
  evmAddressToQor,
  evmRpcCall,
  fetchBridgeReadiness,
  fetchEvmWindowStatus,
  formatUnits,
  padAddress32,
} from "@/lib/diana";

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export interface DianaWalletState {
  address: string | null;
  qorAddress: string;
  chainId: number | null;
  isDianaChain: boolean;
  qorBalance: string;
  fusdBalance: string;
  fusdBalanceRaw: bigint;
  fusdAllowanceRaw: bigint;
  readiness: BridgeReadiness;
  evmWindow: EvmWindowStatus;
  connecting: boolean;
  error: string | null;
  hasProvider: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchAccount: () => Promise<void>;
  switchToDiana: () => Promise<void>;
  refreshBalances: () => Promise<void>;
  sendTx: (tx: { to: string; data: string; value?: string; gas?: string }) => Promise<string>;
}

export function useDianaWallet(): DianaWalletState {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [qorBalance, setQorBalance] = useState("0.00");
  const [fusdBalance, setFusdBalance] = useState("0.00");
  const [fusdBalanceRaw, setFusdBalanceRaw] = useState(0n);
  const [fusdAllowanceRaw, setFusdAllowanceRaw] = useState(0n);
  const [readiness, setReadiness] = useState<BridgeReadiness>({
    allowlisted: false,
    latestHeight: null,
    proposalStatus: null,
  });
  const [evmWindow, setEvmWindow] = useState<EvmWindowStatus>({
    open: false,
    expiryHeight: null,
    remainingTxs: null,
  });
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasProvider = typeof window !== "undefined" && Boolean(window.ethereum);
  const qorAddress = address ? evmAddressToQor(address) : "";
  const isDianaChain = chainId === DIANA_CONFIG.chainId;

  const refreshNetworkReadiness = useCallback(async () => {
    try {
      const next = await fetchBridgeReadiness();
      setReadiness(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  const refreshBalances = useCallback(async () => {
    const net = await refreshNetworkReadiness();
    if (!address) return;
    try {
      const paddedOwner = padAddress32(address);
      const paddedSpender = padAddress32(DIANA_CONFIG.escrowAddress);
      const [qorHex, fusdHex, allowHex, win] = await Promise.all([
        evmRpcCall<string>("eth_getBalance", [address, "latest"]),
        evmRpcCall<string>("eth_call", [
          { to: DIANA_CONFIG.fusdAddress, data: `0x70a08231${paddedOwner}` },
          "latest",
        ]),
        evmRpcCall<string>("eth_call", [
          {
            to: DIANA_CONFIG.fusdAddress,
            data: `0xdd62ed3e${paddedOwner}${paddedSpender}`,
          },
          "latest",
        ]),
        fetchEvmWindowStatus(
          evmAddressToQor(address),
          net?.latestHeight ?? readiness.latestHeight
        ),
      ]);
      const qorWei = BigInt(qorHex || "0x0");
      const fusdRaw = BigInt(fusdHex || "0x0");
      const allowRaw = BigInt(allowHex || "0x0");
      setQorBalance(formatUnits(qorWei, 18, 2));
      setFusdBalance(formatUnits(fusdRaw, 6, 2));
      setFusdBalanceRaw(fusdRaw);
      setFusdAllowanceRaw(allowRaw);
      setEvmWindow(win);
    } catch {
      // Keep previous balances if transient RPC blip occurs
    }
  }, [address, readiness.latestHeight, refreshNetworkReadiness]);

  const switchToDiana = useCallback(async () => {
    const eth = window.ethereum;
    if (!eth) throw new Error("No EVM wallet found (install QoreX or MetaMask).");
    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: DIANA_CONFIG.chainIdHex }],
      });
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4902) {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: DIANA_CONFIG.chainIdHex,
              chainName: DIANA_CONFIG.chainName,
              nativeCurrency: DIANA_CONFIG.nativeCurrency,
              rpcUrls: [DIANA_CONFIG.evmRpc],
            },
          ],
        });
      } else {
        throw err;
      }
    }
    const hexChain = (await eth.request({ method: "eth_chainId" })) as string;
    setChainId(parseInt(hexChain, 16));
  }, []);

  const connect = useCallback(async () => {
    const eth = window.ethereum;
    if (!eth) {
      setError("No browser wallet detected. Open in QoreX or MetaMask.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const accounts = (await eth.request({
        method: "eth_requestAccounts",
      })) as string[];
      if (accounts[0]) setAddress(accounts[0]);
      const hexChain = (await eth.request({ method: "eth_chainId" })) as string;
      const parsed = parseInt(hexChain, 16);
      setChainId(parsed);
      if (parsed !== DIANA_CONFIG.chainId) {
        await switchToDiana();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection failed.");
    } finally {
      setConnecting(false);
    }
  }, [switchToDiana]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setQorBalance("0.00");
    setFusdBalance("0.00");
    setFusdBalanceRaw(0n);
    setFusdAllowanceRaw(0n);
    setEvmWindow({ open: false, expiryHeight: null, remainingTxs: null });
    setError(null);
  }, []);

  const switchAccount = useCallback(async () => {
    const eth = window.ethereum;
    if (!eth) return;
    setConnecting(true);
    setError(null);
    try {
      await eth.request({
        method: "wallet_requestPermissions",
        params: [{ eth_accounts: {} }],
      });
      const accounts = (await eth.request({
        method: "eth_requestAccounts",
      })) as string[];
      if (accounts[0]) setAddress(accounts[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account switch cancelled.");
    } finally {
      setConnecting(false);
    }
  }, []);

  const sendTx = useCallback(
    async (tx: { to: string; data: string; value?: string; gas?: string }) => {
      const eth = window.ethereum;
      if (!eth || !address) throw new Error("Connect your wallet first.");
      if (chainId !== DIANA_CONFIG.chainId) {
        await switchToDiana();
      }
      const params: Record<string, string> = {
        from: address,
        to: tx.to,
        data: tx.data,
        value: tx.value ?? "0x0",
      };
      if (tx.gas) params.gas = tx.gas;
      const txHash = (await eth.request({
        method: "eth_sendTransaction",
        params: [params],
      })) as string;
      return txHash;
    },
    [address, chainId, switchToDiana]
  );

  useEffect(() => {
    refreshNetworkReadiness();
    const timer = setInterval(refreshNetworkReadiness, 30_000);
    return () => clearInterval(timer);
  }, [refreshNetworkReadiness]);

  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;
    eth
      .request({ method: "eth_accounts" })
      .then((accs) => {
        const list = accs as string[];
        if (list[0]) setAddress(list[0]);
      })
      .catch(() => {});
    eth
      .request({ method: "eth_chainId" })
      .then((hex) => setChainId(parseInt(hex as string, 16)))
      .catch(() => {});

    const onAccounts = (accs: unknown) => {
      const list = accs as string[];
      setAddress(list[0] ?? null);
    };
    const onChain = (hex: unknown) => {
      setChainId(parseInt(hex as string, 16));
    };
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, []);

  useEffect(() => {
    if (address) {
      refreshBalances();
    }
  }, [address, chainId, refreshBalances]);

  return {
    address,
    qorAddress,
    chainId,
    isDianaChain,
    qorBalance,
    fusdBalance,
    fusdBalanceRaw,
    fusdAllowanceRaw,
    readiness,
    evmWindow,
    connecting,
    error,
    hasProvider,
    connect,
    disconnect,
    switchAccount,
    switchToDiana,
    refreshBalances,
    sendTx,
  };
}
