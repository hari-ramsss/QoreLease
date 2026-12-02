import { DIANA_CONFIG } from "./diana";

export interface QoreXNativeKey {
  name: string;
  algo: string;
  pubKey: Uint8Array;
  address: Uint8Array;
  bech32Address: string;
  pubKeyHex?: string;
}

export interface QoreXNativeProvider {
  isQoreX?: boolean;
  capabilities?: string[];
  enable: (chainId: string) => Promise<void>;
  getKey: (chainId: string) => Promise<QoreXNativeKey>;
  signAndBroadcast: (tx: {
    chainId: string;
    messages: { typeUrl: string; value: Uint8Array | string }[];
    fee: { amount: { denom: string; amount: string }[]; gas: string };
    memo?: string;
  }) => Promise<{ transactionHash?: string; txhash?: string; code?: number; rawLog?: string }>;
}

declare global {
  interface Window {
    qorex?: {
      evm?: unknown;
      native?: QoreXNativeProvider;
      svm?: unknown;
    };
  }
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function encodeVarint(value: number): Uint8Array {
  const bytes: number[] = [];
  let v = value >>> 0;
  while (v >= 0x80) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  bytes.push(v);
  return new Uint8Array(bytes);
}

function encodeTag(fieldNumber: number, wireType: number): Uint8Array {
  return encodeVarint((fieldNumber << 3) | wireType);
}

function encodeBytesField(fieldNumber: number, data: Uint8Array): Uint8Array {
  if (data.length === 0) return new Uint8Array(0);
  return concatBytes([encodeTag(fieldNumber, 2), encodeVarint(data.length), data]);
}

function encodeStringField(fieldNumber: number, value: string): Uint8Array {
  if (!value) return new Uint8Array(0);
  return encodeBytesField(fieldNumber, new TextEncoder().encode(value));
}

function encodeUint64Field(fieldNumber: number, value: number): Uint8Array {
  if (!value) return new Uint8Array(0);
  return concatBytes([encodeTag(fieldNumber, 0), encodeVarint(value)]);
}

export function encodeMsgOpenEVMWindow(params: {
  sender: string;
  blocks: number;
  maxTxs: number;
  maxValue: string;
}): Uint8Array {
  return concatBytes([
    encodeStringField(1, params.sender),
    encodeUint64Field(2, params.blocks),
    encodeUint64Field(3, params.maxTxs),
    encodeStringField(4, params.maxValue),
  ]);
}

function encodeCoin(denom: string, amount: string): Uint8Array {
  return concatBytes([
    encodeStringField(1, denom),
    encodeStringField(2, amount),
  ]);
}

export function encodeMsgDelegate(params: {
  delegatorAddress: string;
  validatorAddress: string;
  denom: string;
  amount: string;
}): Uint8Array {
  const coinBytes = encodeCoin(params.denom, params.amount);
  return concatBytes([
    encodeStringField(1, params.delegatorAddress),
    encodeStringField(2, params.validatorAddress),
    encodeBytesField(3, coinBytes),
  ]);
}

export function encodeMsgExecuteContract(params: {
  sender: string;
  contract: string;
  msg: Record<string, unknown>;
  funds?: { denom: string; amount: string }[];
}): Uint8Array {
  const msgBytes = new TextEncoder().encode(JSON.stringify(params.msg));
  const parts: Uint8Array[] = [
    encodeStringField(1, params.sender),
    encodeStringField(2, params.contract),
    encodeBytesField(3, msgBytes),
  ];
  for (const coin of params.funds ?? []) {
    parts.push(encodeBytesField(5, encodeCoin(coin.denom, coin.amount)));
  }
  return concatBytes(parts);
}

export function getQoreXNative(): QoreXNativeProvider | null {
  if (typeof window === "undefined") return null;
  return window.qorex?.native ?? null;
}

export async function connectQoreXNative(): Promise<QoreXNativeKey> {
  const native = getQoreXNative();
  if (!native) {
    throw new Error("QoreX Native provider not found.");
  }
  await native.enable("qorechain-diana");
  return native.getKey("qorechain-diana");
}

export async function broadcastQoreXNative(params: {
  messages: { typeUrl: string; value: Uint8Array }[];
  gas?: string;
  feeUqor?: string;
  memo?: string;
}): Promise<string> {
  const native = getQoreXNative();
  if (!native) throw new Error("QoreX Native provider not found.");
  await native.enable("qorechain-diana");
  const res = await native.signAndBroadcast({
    chainId: DIANA_CONFIG.chainId === 9800 ? "qorechain-diana" : "qorechain-diana",
    messages: params.messages,
    fee: {
      amount: [{ denom: "uqor", amount: params.feeUqor ?? "110000" }],
      gas: params.gas ?? "1000000",
    },
    memo: params.memo ?? "",
  });
  if (res.code && res.code !== 0) {
    throw new Error(res.rawLog ?? `Native tx failed with code ${res.code}`);
  }
  return res.transactionHash ?? res.txhash ?? "";
}

export async function openPqcEvmWindow(expectedQorAddress?: string): Promise<string> {
  const key = await connectQoreXNative();
  if (
    expectedQorAddress &&
    key.bech32Address.toLowerCase() !== expectedQorAddress.toLowerCase()
  ) {
    throw new Error(
      `QoreX Native is on ${key.bech32Address.slice(0, 10)}…${key.bech32Address.slice(-5)}, but EVM is on ${expectedQorAddress.slice(0, 10)}…${expectedQorAddress.slice(-5)}. Switch QoreX Wallet to the matching account first.`
    );
  }
  return broadcastQoreXNative({
    messages: [
      {
        typeUrl: "/qorechain.pqc.v1.MsgOpenEVMWindow",
        value: encodeMsgOpenEVMWindow({
          sender: key.bech32Address,
          blocks: 3600,
          maxTxs: 10,
          maxValue: "25000000",
        }),
      },
    ],
    gas: "300000",
    feeUqor: "35000",
  });
}
