#!/usr/bin/env node
/**
 * Live Diana preflight & Proposal B (Cross-VM allowlist) generator.
 * Read-only against Diana public endpoints; writes optional JSON to stdout or file.
 */

const REST_BASE = process.env.QORE_REST_URL ?? "https://api-testnet.qore.host";
const EVM_RPC = process.env.QORE_EVM_RPC_URL ?? "https://evm-testnet.qore.host";

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return res.json();
}

async function fetchEvmChainId() {
  const res = await fetch(EVM_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${EVM_RPC}`);
  }
  const payload = await res.json();
  return Number.parseInt(payload.result, 16);
}

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const [crossvm, wasmParams, disableList, votingParams, evmChainId] = await Promise.all([
    fetchJson(`${REST_BASE}/qorechain/crossvm/v1/params`),
    fetchJson(`${REST_BASE}/cosmwasm/wasm/v1/codes/params`),
    fetchJson(`${REST_BASE}/cosmos/circuit/v1/disable_list`),
    fetchJson(`${REST_BASE}/cosmos/gov/v1/params/voting`),
    fetchEvmChainId(),
  ]);

  const summary = {
    checkedAt: new Date().toISOString(),
    evmChainId,
    crossvmEnabled: crossvm.enabled,
    allowedTargetsCount: (crossvm.bridge_allowed_targets ?? []).length,
    codeUploadAccess: wasmParams.params?.code_upload_access,
    instantiateDefaultPermission: wasmParams.params?.instantiate_default_permission,
    circuitDisabledList: disableList.disabled_list ?? [],
    votingParams: votingParams.params ?? votingParams,
  };

  console.log(JSON.stringify(summary, null, 2));

  const targetContract = parseArg("--allow-target");
  const codeId = parseArg("--code-id");
  const historyLen = parseArg("--history-len") ?? "1";
  const authority = parseArg("--authority") ?? "qor10d07y265gmmuvt4z0w9aw880jnsr700jwfyxr3";

  if (targetContract && codeId) {
    const target = targetContract.startsWith("cosmwasm:")
      ? targetContract
      : `cosmwasm:${targetContract}`;
    const updatedTargets = Array.from(
      new Set([...(crossvm.bridge_allowed_targets ?? []), target])
    );
    const updatedPins = [
      ...(crossvm.bridge_target_pins ?? []).filter((p) => p.target !== target),
      {
        target,
        code_id: String(codeId),
        history_len: String(historyLen),
        svm_code_hash: null,
        svm_deploy_slot: "0",
      },
    ];
    const proposalB = {
      messages: [
        {
          "@type": "/qorechain.crossvm.v1.MsgUpdateParams",
          authority,
          params: {
            ...crossvm,
            bridge_allowed_targets: updatedTargets,
            bridge_target_pins: updatedPins,
          },
        },
      ],
      metadata: "",
      deposit: "10000000uqor",
      title: `Allowlist QoreLease registry ${target}`,
      summary: `Add ${target} (code_id=${codeId}, history_len=${historyLen}) to crossvm bridge_allowed_targets and bridge_target_pins while preserving all existing Diana parameters.`,
    };
    console.log("\n--- Proposal B (MsgUpdateParams) ---");
    console.log(JSON.stringify(proposalB, null, 2));
  }
}

main().catch((err) => {
  console.error("Preflight failed:", err.message);
  process.exit(1);
});
