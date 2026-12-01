import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  createPublicClient, createWalletClient, defineChain, formatUnits, http,
  keccak256, stringToHex, zeroAddress, type Abi, type Address, type Hex,
} from "viem";
import { generatePrivateKey, mnemonicToAccount, privateKeyToAccount } from "viem/accounts";
import { runInvoiceDemo } from "./demo-workload.ts";
import { encodeSettlement } from "./monitor.ts";
import { PROVIDER_OFFER_TYPES, type ProviderOfferAuthorization } from "./provider-offer.ts";
import { InMemoryNativeClient, fixtureJob, fixtureReservation, fixtureSlot } from "./nativeClient.ts";

const exec = promisify(execFile);
const evmRoot = fileURLToPath(new URL("../../../contracts/evm/", import.meta.url));
const nativeRoot = fileURLToPath(new URL("../../../contracts/qorelease-registry/", import.meta.url));
const tokenUnit = 1_000_000n;
const requestedA = 70;
const requestedB = 50;

function toWslPath(windowsPath: string): string {
  const match = /^([A-Za-z]):[\\/]/.exec(windowsPath);
  if (!match) throw new Error("Expected an absolute Windows path");
  return "/mnt/" + match[1].toLowerCase() + "/" + windowsPath.slice(3).replaceAll("\\", "/");
}

function verify(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function anvilPort(child: ChildProcessWithoutNullStreams): Promise<number> {
  return new Promise((resolve, reject) => {
    let startup = "";
    const timeout = setTimeout(() => finish(new Error("Anvil startup timed out")), 10_000);
    function finish(error?: Error, port?: number) {
      clearTimeout(timeout);
      child.stdout.off("data", onData);
      child.off("exit", onExit);
      child.off("error", finish);
      if (error) reject(error);
      else resolve(port!);
    }
    function onExit() {
      finish(new Error("Anvil stopped before opening its local port"));
    }
    function onData(chunk: Buffer) {
      startup = (startup + chunk.toString()).slice(-16_384);
      const match = /Listening on 127\.0\.0\.1:(\d+)/.exec(startup);
      if (match) finish(undefined, Number(match[1]));
    }
    child.stdout.on("data", onData);
    child.once("exit", onExit);
    child.once("error", finish);
  });
}

export async function runBookingDemo() {
  const options = { timeout: 120_000, maxBuffer: 2_000_000 };
  const forgeCommand = process.platform === "win32"
    ? exec("wsl", [
      "-d", "Ubuntu", "--cd", toWslPath(evmRoot), "--", "bash", "-lc",
      "export PATH=\"$HOME/.foundry/bin:$PATH\"; forge test --json --match-path test/QoreLeaseEscrow.t.sol",
    ], { ...options, cwd: evmRoot })
    : exec("forge", ["test", "--json", "--match-path", "test/QoreLeaseEscrow.t.sol"], { ...options, cwd: evmRoot });
  const [native, evm] = await Promise.all([
    exec("cargo", ["test", "--locked", "--test", "e2e_native", "--", "--nocapture"], { ...options, cwd: nativeRoot }),
    forgeCommand,
  ]);
  const bond = /QORELEASE_DEMO_BOND (\d+) (\d+)/.exec(native.stdout);
  verify(bond, "the Native test did not report its final bond");
  type ForgeSuite = { test_results: Record<string, { status: string }> };
  const cases = Object.assign({}, ...Object.values(JSON.parse(evm.stdout) as Record<string, ForgeSuite>)
    .map((suite) => suite.test_results)) as ForgeSuite["test_results"];
  for (const name of ["laterEvmRevertUndoesMockedNativeStateChange",
    "localOverbookingRejectionRollsBackBuyerBTransfer", "validSettlementPaysProviderAndBlocksDuplicateSettlement"]) {
    verify(cases[`test_${name}()`]?.status === "Success", `Foundry did not pass ${name}`);
  }

  const anvil = process.platform === "win32"
    ? spawn("wsl", [
      "-d", "Ubuntu", "--cd", toWslPath(evmRoot), "--", "bash", "-lc",
      "export PATH=\"$HOME/.foundry/bin:$PATH\"; exec anvil --host 127.0.0.1 --port 0 --accounts 3",
    ], { cwd: evmRoot })
    : spawn("anvil", ["--host", "127.0.0.1", "--port", "0", "--accounts", "3"], { cwd: evmRoot });
  anvil.stderr.resume();
  try {
    const port = await anvilPort(anvil);
    anvil.stdout.resume();
    return { ...await runTransactions(port), bondAvailableUqor: bond[1], bondLockedUqor: bond[2] };
  } finally {
    anvil.kill();
  }
}

async function runTransactions(port: number) {
  const local = defineChain({
    id: 31_337,
    name: "Local Anvil",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [`http://127.0.0.1:${port}`] } },
  });
  const mnemonic = "test test test test test test test test test test test junk";
  const buyerA = mnemonicToAccount(mnemonic);
  const buyerB = mnemonicToAccount(mnemonic, { addressIndex: 1 });
  const providerAccount = mnemonicToAccount(mnemonic, { addressIndex: 2 });
  const provider = providerAccount.address;
  const monitors = [privateKeyToAccount(generatePrivateKey()), privateKeyToAccount(generatePrivateKey())] as const;
  const chain = createPublicClient({ chain: local, transport: http(), pollingInterval: 100 });
  const wallet = createWalletClient({ chain: local, transport: http(), account: buyerA });

  const artifacts = new Map<string, { abi: Abi; bytecode: { object: Hex } }>();
  for (const name of ["MockFUSD", "MockCrossVMBridge", "QoreLeaseEscrow", "MockNativeTarget"]) {
    artifacts.set(name, JSON.parse(await readFile(`${evmRoot}out/${name}.sol/${name}.json`, "utf8")));
  }
  const read = (name: string, address: Address, functionName: string, args: readonly unknown[] = []) =>
    chain.readContract({ abi: artifacts.get(name)!.abi, address, functionName, args });
  const receipt = (hash: Hex) => chain.waitForTransactionReceipt({ hash, timeout: 15_000 });
  const deploy = async (name: string, args: readonly unknown[] = []) => {
    const { abi, bytecode } = artifacts.get(name)!;
    const result = await receipt(await wallet.deployContract({ abi, bytecode: bytecode.object, args }));
    verify(result.status === "success" && result.contractAddress, `could not deploy ${name} locally`);
    return result.contractAddress;
  };
  const write = async (name: string, address: Address, functionName: string, args: readonly unknown[],
    account = buyerA, expectRevert = false) => {
    const result = await receipt(await wallet.writeContract({ abi: artifacts.get(name)!.abi,
      address, functionName, args, account, gas: expectRevert ? 3_000_000n : undefined }));
    verify(result.status === (expectRevert ? "reverted" : "success"), `unexpected result from ${functionName}`);
    return result.transactionHash;
  };

  const token = await deploy("MockFUSD");
  const bridge = await deploy("MockCrossVMBridge", [zeroAddress]);
  const escrow = await deploy("QoreLeaseEscrow", [token, buyerA.address, bridge, "qor1localregistry", "qor1localescrow"]);
  const nativeMock = await deploy("MockNativeTarget", [100n, bridge, escrow]);
  await write("MockCrossVMBridge", bridge, "setNativeTarget", [nativeMock]);
  await write("MockNativeTarget", nativeMock, "setProviderPayout", [provider]);
  for (const monitor of monitors) await write("QoreLeaseEscrow", escrow, "authorizeMonitor", [monitor.address, true]);
  for (const buyer of [buyerA, buyerB]) {
    await write("MockFUSD", token, "mint", [buyer.address, 1_000n * tokenUnit]);
    await write("MockFUSD", token, "approve", [escrow, 1_000n * tokenUnit], buyer);
  }

  const now = Number((await chain.getBlock()).timestamp);
  const termsHash = keccak256(stringToHex("sample invoice extraction terms"));
  const slotTermsHash = keccak256(stringToHex("published invoice slot"));
  const job = fixtureJob({
    termsHash, slotTermsHash, startTime: now, deadline: now + 900,
    requestedUnits: requestedA, permittedUnits: requestedA,
  });
  async function createJob(account: typeof buyerA, units: number, index: bigint) {
    const request = {
      salt: keccak256(stringToHex(`buyer-${index}`)), termsHash, slotTermsHash,
      providerId: job.providerId, slotId: job.slotId, startTime: BigInt(now), endTime: BigInt(job.deadline),
      units, pricePerUnit: tokenUnit, minSuccessBps: 9_800, maxP95LatencyMs: 800,
    };
    const offer: ProviderOfferAuthorization = {
      providerId: job.providerId,
      slotId: job.slotId,
      providerPayout: provider,
      pricePerUnit: tokenUnit,
      maxUnits: 100,
      termsHash,
      slotTermsHash,
      startTime: BigInt(now),
      endTime: BigInt(job.deadline),
      minSuccessBps: 9_800,
      maxP95LatencyMs: 800,
      expiration: BigInt(job.deadline),
      nonce: index,
    };
    const signature = await providerAccount.signTypedData({
      domain: { name: "QoreLease", version: "1", chainId: local.id, verifyingContract: escrow },
      types: PROVIDER_OFFER_TYPES,
      primaryType: "ProviderOffer",
      message: offer,
    });
    await write("QoreLeaseEscrow", escrow, "createRequest", [request, offer, signature], account);
    return {
      jobId: await read("QoreLeaseEscrow", escrow, "jobIdAt", [index]) as Hex,
      signature,
      offer,
    };
  }
  const balance = async (address: Address) => await read("MockFUSD", token, "balanceOf", [address]) as bigint;
  const capacity = Number(await read("MockNativeTarget", nativeMock, "capacity"));
  const accepted = await createJob(buyerA, requestedA, 0n);
  const jobA = accepted.jobId;
  const bookingHash = await write("QoreLeaseEscrow", escrow, "acceptOffer", [jobA]);
  const reserved = Number(await read("MockNativeTarget", nativeMock, "totalReserved"));
  const held = await balance(escrow);
  verify(reserved === requestedA && held === BigInt(requestedA) * tokenUnit, "booking state mismatch");

  const jobB = await createJob(buyerB, requestedB, 1n);
  const buyerBefore = await balance(buyerB.address);
  const allowanceBefore = await read("MockFUSD", token, "allowance", [buyerB.address, escrow]);
  const rejectedHash = await write("QoreLeaseEscrow", escrow, "acceptOffer", [jobB.jobId], buyerB, true);
  const buyerAfter = await balance(buyerB.address);
  const allowanceAfter = await read("MockFUSD", token, "allowance", [buyerB.address, escrow]);
  verify(buyerBefore === buyerAfter && allowanceBefore === allowanceAfter && await balance(escrow) === held
    && Number(await read("MockNativeTarget", nativeMock, "totalReserved")) === reserved, "rejected booking changed state");

  job.jobId = jobA;
  const native = new InMemoryNativeClient(now);
  native.seedSlot(fixtureSlot(job, { totalUnits: capacity, reservedUnits: reserved }));
  native.seedReservation(fixtureReservation(job, { units: reserved }));
  const { delivery, first, second } = await runInvoiceDemo(native, job, { chainId: local.id, escrow }, monitors);
  const settled = await receipt(await wallet.sendTransaction({ to: escrow, data: encodeSettlement(first, second) }));
  const paid = await balance(provider);
  verify(settled.status === "success" && await balance(escrow) === 0n && paid === held
    && await read("MockNativeTarget", nativeMock, "isFinalized", [jobA]) === true, "settlement state mismatch");
  return {
    source: "local-evm-mock-transaction",
    chainId: local.id,
    escrowAddress: escrow,
    capacity, reserved, availableAfterRejection: capacity - reserved, rejectedUnits: requestedB,
    buyerBefore: formatUnits(buyerBefore, 6), buyerAfter: formatUnits(buyerAfter, 6), held: formatUnits(held, 6),
    allowanceUnchanged: true, providerPaid: formatUnits(paid, 6), escrowAfterSettlement: "0",
    jobId: jobA, bookingHash, rejectedHash, settlementHash: settled.transactionHash, settlementBlock: String(settled.blockNumber),
    providerAuthorization: {
      providerId: accepted.offer.providerId,
      slotId: accepted.offer.slotId,
      providerPayout: provider,
      pricePerUnit: formatUnits(accepted.offer.pricePerUnit, 6),
      maxUnits: accepted.offer.maxUnits,
      acceptedUnits: requestedA,
      termsHash: accepted.offer.termsHash,
      slotTermsHash: accepted.offer.slotTermsHash,
      startTime: String(accepted.offer.startTime),
      endTime: String(accepted.offer.endTime),
      minSuccessBps: accepted.offer.minSuccessBps,
      maxP95LatencyMs: accepted.offer.maxP95LatencyMs,
      expiration: String(accepted.offer.expiration),
      nonce: String(accepted.offer.nonce),
      domainChainId: local.id,
      verifyingContract: escrow,
      signature: accepted.signature,
    },
    completedUnits: delivery.completedUnits, failedUnits: delivery.failedUnits, p95LatencyMs: delivery.p95LatencyMs,
    monitors: [first, second], forcedRollback: true, partialRefundVerified: true,
  };
}
