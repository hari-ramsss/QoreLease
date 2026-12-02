export const DIANA_CONFIG = {
  chainId: 9800,
  chainIdHex: "0x2648",
  chainName: "QoreChain Diana Testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  evmRpc: "https://evm-testnet.qore.host",
  restUrl: "https://api-testnet.qore.host",
  escrowAddress: "0x78d87D3818226f37892F0AEa3fd8F871DE796938" as const,
  fusdAddress: "0x97143B771D34ddb9130b807b135Ae675A5a963CA" as const,
  bridgeAddress: "0x0000000000000000000000000000000000000901" as const,
  registryAddress:
    "qor15y6jsaha7ehetf2fwr8fvgxpa98w2a3m0q4rva09tfrtqlk33ffq8csaaz" as const,
  escrowNativeIdentity:
    "qor10rv86wqcyfhn0zf0pt4rlk8cw808j6fcasrrl5" as const,
  codeId: "870",
  allowlistProposalId: "66",
} as const;

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function bech32Polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= BECH32_GEN[i];
    }
  }
  return chk;
}

function hrpExpand(hrp: string): number[] {
  const ret: number[] = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

export function evmAddressToQor(address: string): string {
  const clean = address.toLowerCase().replace(/^0x/, "");
  if (clean.length !== 40) return "";
  const bytes: number[] = [];
  for (let i = 0; i < 40; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  let acc = 0;
  let bits = 0;
  const words: number[] = [];
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      words.push((acc >>> bits) & 31);
    }
  }
  if (bits > 0) words.push((acc << (5 - bits)) & 31);
  const mod =
    bech32Polymod([...hrpExpand("qor"), ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum: number[] = [];
  for (let i = 0; i < 6; i++) checksum.push((mod >>> (5 * (5 - i))) & 31);
  return "qor1" + [...words, ...checksum].map((i) => BECH32_CHARSET[i]).join("");
}

export function shortAddr(addr: string, head = 6, tail = 4): string {
  if (!addr || addr.length <= head + tail + 2) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function padAddress32(addr: string): string {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

export function padUint256(val: bigint | number | string): string {
  return BigInt(val).toString(16).padStart(64, "0");
}

export async function evmRpcCall<T = string>(
  method: string,
  params: unknown[]
): Promise<T> {
  const res = await fetch(DIANA_CONFIG.evmRpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = (await res.json()) as { result?: T; error?: { message?: string } };
  if (json.error) {
    throw new Error(json.error.message ?? `RPC error calling ${method}`);
  }
  return json.result as T;
}

export async function waitForEvmReceipt(
  txHash: string,
  timeoutMs = 30_000
): Promise<{ status: string; blockNumber: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const receipt = await evmRpcCall<{
      status?: string;
      blockNumber?: string;
    } | null>("eth_getTransactionReceipt", [txHash]);
    if (receipt && receipt.status) {
      return {
        status: receipt.status,
        blockNumber: receipt.blockNumber ?? "0x0",
      };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Timed out waiting for receipt (${txHash})`);
}

export async function queryCosmWasmSmart<T = unknown>(
  msg: Record<string, unknown>
): Promise<T> {
  const bytes = new TextEncoder().encode(JSON.stringify(msg));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  const res = await fetch(
    `${DIANA_CONFIG.restUrl}/cosmwasm/wasm/v1/contract/${DIANA_CONFIG.registryAddress}/smart/${encodeURIComponent(b64)}`
  );
  if (!res.ok) {
    throw new Error(`CosmWasm query failed (${res.status})`);
  }
  const json = (await res.json()) as { data: T };
  return json.data;
}

export interface BridgeReadiness {
  allowlisted: boolean;
  latestHeight: string | null;
  proposalStatus: string | null;
}

export async function fetchBridgeReadiness(): Promise<BridgeReadiness> {
  const [paramsRes, propRes, blockRes] = await Promise.all([
    fetch(`${DIANA_CONFIG.restUrl}/qorechain/crossvm/v1/params`).catch(() => null),
    fetch(
      `${DIANA_CONFIG.restUrl}/cosmos/gov/v1/proposals/${DIANA_CONFIG.allowlistProposalId}`
    ).catch(() => null),
    fetch(
      `${DIANA_CONFIG.restUrl}/cosmos/base/tendermint/v1beta1/blocks/latest`
    ).catch(() => null),
  ]);

  let allowlisted = false;
  if (paramsRes?.ok) {
    const pJson = (await paramsRes.json()) as {
      bridge_allowed_targets?: string[];
      params?: { bridge_allowed_targets?: string[] };
    };
    const p = pJson.params ?? pJson;
    const target = `cosmwasm:${DIANA_CONFIG.registryAddress}`;
    allowlisted = Boolean(p.bridge_allowed_targets?.includes(target));
  }

  let proposalStatus: string | null = null;
  if (propRes?.ok) {
    const gJson = (await propRes.json()) as {
      proposal?: { status?: string };
    };
    proposalStatus = gJson.proposal?.status ?? null;
  }

  let latestHeight: string | null = null;
  if (blockRes?.ok) {
    const bJson = (await blockRes.json()) as {
      block?: { header?: { height?: string } };
    };
    latestHeight = bJson.block?.header?.height ?? null;
  }

  return { allowlisted, latestHeight, proposalStatus };
}

export interface EvmWindowStatus {
  open: boolean;
  expiryHeight: string | null;
  remainingTxs: string | null;
}

export async function fetchEvmWindowStatus(
  qorAddress: string,
  latestHeight: string | null
): Promise<EvmWindowStatus> {
  if (!qorAddress) return { open: false, expiryHeight: null, remainingTxs: null };
  try {
    const res = await fetch(
      `${DIANA_CONFIG.restUrl}/qorechain/pqc/v1/evm_window/${qorAddress}`
    );
    if (!res.ok) return { open: false, expiryHeight: null, remainingTxs: null };
    const json = (await res.json()) as {
      found?: boolean;
      live?: boolean;
      expiry_height?: string;
      remaining_txs?: string;
      max_txs?: string;
      used_txs?: string;
      txs_used?: string;
    };
    if (json.found === false || !json.expiry_height) {
      return { open: false, expiryHeight: null, remainingTxs: null };
    }
    const exp = BigInt(json.expiry_height);
    const cur = latestHeight ? BigInt(latestHeight) : 0n;
    const used = json.used_txs ?? json.txs_used;
    const rem =
      json.remaining_txs ??
      (json.max_txs && used
        ? String(Math.max(0, Number(json.max_txs) - Number(used)))
        : null);
    const open =
      json.live === true ||
      (exp > cur && (rem === null || Number(rem) > 0));
    return { open, expiryHeight: json.expiry_height, remainingTxs: rem };
  } catch {
    return { open: false, expiryHeight: null, remainingTxs: null };
  }
}

export function formatUnits(raw: bigint, decimals: number, precision = 2): string {
  const divisor = 10n ** BigInt(decimals);
  const whole = raw / divisor;
  const frac = raw % divisor;
  if (precision <= 0) return whole.toString();
  const fracStr = frac.toString().padStart(decimals, "0").slice(0, precision);
  return `${whole.toString()}.${fracStr}`;
}
