const DEFAULT_REST = "https://api-testnet.qore.host";
const DEFAULT_EVM_RPC = "https://evm-testnet.qore.host";
const CACHE = new Map();
const PREFLIGHT = [
  ["latestBlock", "/cosmos/base/tendermint/v1beta1/blocks/latest"],
  ["crossvmParams", "/qorechain/crossvm/v1/params"],
  ["wasmParams", "/cosmwasm/wasm/v1/codes/params"],
  ["circuitBreaker", "/cosmos/circuit/v1/disable_list"],
  ["proposal58", "/cosmos/gov/v1/proposals/58"],
  ["govParams", "/cosmos/gov/v1/params/voting"],
  ["evmParams", "/cosmos/evm/vm/v1/params"],
];

async function getJson(url, fetchImpl, init = {}) {
  const response = await fetchImpl(url, {
    ...init,
    headers: { "User-Agent": "QoreLease-Diana-ReadOnly/1.0", ...init.headers },
    signal: AbortSignal.timeout(6_000),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

async function readResources(rest, evmRpc, fetchImpl, escrowAddress) {
  const requests = PREFLIGHT.map(async ([key, path]) => [
    key,
    await getJson(rest + path, fetchImpl),
  ]);
  requests.push((async () => {
    const payload = await getJson(evmRpc, fetchImpl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
    });
    if (payload.error || typeof payload.result !== "string" || !/^0x[0-9a-f]+$/i.test(payload.result)) {
      throw new Error("Invalid eth_chainId response");
    }
    return ["evmChainId", Number.parseInt(payload.result, 16)];
  })());
  if (escrowAddress) {
    requests.push((async () => [
      "evmAuthorizationWindow",
      await getJson(rest + "/qorechain/pqc/v1/evm_window/" + escrowAddress, fetchImpl),
    ])());
  }
  const settled = await Promise.allSettled(requests);
  const resources = new Map();
  settled.forEach((result, index) => {
    const fallbackKey = index === PREFLIGHT.length ? "evmChainId" : "evmAuthorizationWindow";
    if (result.status === "fulfilled") resources.set(result.value[0], { ok: true, value: result.value[1] });
    else {
      const key = PREFLIGHT[index]?.[0] ?? fallbackKey;
      resources.set(key, { ok: false, error: result.reason instanceof Error ? result.reason.message : String(result.reason) });
    }
  });
  if (!escrowAddress) {
    resources.set("evmAuthorizationWindow", {
      ok: false,
      error: "Unavailable: no deployed product escrow address is configured for the per-address query.",
    });
  }
  return resources;
}

function metric(key, resource, select, endpoint, checkedAt) {
  let value;
  let error = resource?.error ?? "Endpoint did not return this field.";
  if (resource?.ok) {
    try {
      value = select(resource.value);
      if (value === undefined || value === null) throw new Error("Field unavailable in response");
      const fresh = { value, status: "live", observedAt: checkedAt, endpoint, error: null };
      CACHE.set(key, fresh);
      return fresh;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    }
  }
  const previous = CACHE.get(key);
  if (previous) return { ...previous, status: "stale", error };
  return { value: null, status: "unavailable", observedAt: null, endpoint, error };
}

function required(value, path) {
  if (value === undefined || value === null) throw new Error("Missing " + path);
  return value;
}

export async function getDianaTelemetry(options = {}) {
  const rest = options.restBase ?? process.env.QORE_REST_URL ?? DEFAULT_REST;
  const evmRpc = options.evmRpc ?? process.env.QORE_EVM_RPC_URL ?? DEFAULT_EVM_RPC;
  const escrowAddress = options.escrowAddress ?? process.env.QORE_ESCROW_EVM_ADDRESS ?? "";
  const fetchImpl = options.fetchImpl ?? fetch;
  if (escrowAddress && !/^0x[0-9a-f]{40}$/i.test(escrowAddress)) {
    throw new Error("QORE_ESCROW_EVM_ADDRESS must be a 20-byte EVM address.");
  }
  const checkedAt = new Date().toISOString();
  const resources = await readResources(rest, evmRpc, fetchImpl, escrowAddress);
  const get = (name) => resources.get(name) ?? { ok: false, error: "No response recorded." };
  const block = get("latestBlock");
  const header = block.ok ? (block.value.sdk_block ?? block.value.block)?.header : null;
  const crossvm = get("crossvmParams");
  const wasm = get("wasmParams");
  const circuit = get("circuitBreaker");
  const proposal = get("proposal58");
  const evm = get("evmParams");
  const gov = get("govParams");
  const restMetric = (name) => rest + "|" + name;

  const telemetry = {
    checkedAt,
    network: "qorechain-diana",
    restBase: rest,
    evmRpc: evmRpc,
    metrics: {
      nativeChainId: metric(restMetric("nativeChainId"), block, (v) => required((v.sdk_block ?? v.block)?.header?.chain_id, "block.header.chain_id"), rest + "/cosmos/base/tendermint/v1beta1/blocks/latest", checkedAt),
      latestHeight: metric(restMetric("latestHeight"), block, (v) => required((v.sdk_block ?? v.block)?.header?.height, "block.header.height"), rest + "/cosmos/base/tendermint/v1beta1/blocks/latest", checkedAt),
      latestBlockTime: metric(restMetric("latestBlockTime"), block, (v) => required((v.sdk_block ?? v.block)?.header?.time, "block.header.time"), rest + "/cosmos/base/tendermint/v1beta1/blocks/latest", checkedAt),
      evmChainId: metric(evmRpc + "|evmChainId", get("evmChainId"), (v) => v, evmRpc + " eth_chainId", checkedAt),
      crossvmEnabled: metric(restMetric("crossvmEnabled"), crossvm, (v) => required(v.enabled, "enabled"), rest + "/qorechain/crossvm/v1/params", checkedAt),
      allowedTargets: metric(restMetric("allowedTargets"), crossvm, (v) => required(v.bridge_allowed_targets, "bridge_allowed_targets"), rest + "/qorechain/crossvm/v1/params", checkedAt),
      targetPins: metric(restMetric("targetPins"), crossvm, (v) => required(v.bridge_target_pins, "bridge_target_pins"), rest + "/qorechain/crossvm/v1/params", checkedAt),
      codeUploadPermission: metric(restMetric("codeUploadPermission"), wasm, (v) => required(v.params?.code_upload_access?.permission, "params.code_upload_access.permission"), rest + "/cosmwasm/wasm/v1/codes/params", checkedAt),
      instantiatePermission: metric(restMetric("instantiatePermission"), wasm, (v) => required(v.params?.instantiate_default_permission, "params.instantiate_default_permission"), rest + "/cosmwasm/wasm/v1/codes/params", checkedAt),
      circuitDisabledList: metric(restMetric("circuitDisabledList"), circuit, (v) => required(v.disabled_list, "disabled_list"), rest + "/cosmos/circuit/v1/disable_list", checkedAt),
      proposal58: metric(restMetric("proposal58"), proposal, (v) => {
        const p = required(v.proposal, "proposal");
        return { status: required(p.status, "proposal.status"), reason: p.failed_reason ?? null, votingEndsAt: p.voting_end_time ?? null };
      }, rest + "/cosmos/gov/v1/proposals/58", checkedAt),
      activeEvmPrecompiles: metric(restMetric("activeEvmPrecompiles"), evm, (v) => required(v.params?.active_static_precompiles, "params.active_static_precompiles"), rest + "/cosmos/evm/vm/v1/params", checkedAt),
      governanceVotingParams: metric(restMetric("governanceVotingParams"), gov, (v) => required(v.params ?? v.voting_params, "params"), rest + "/cosmos/gov/v1/params/voting", checkedAt),
      evmAuthorizationWindow: metric(
        restMetric("evmAuthorizationWindow:" + (escrowAddress.toLowerCase() || "unconfigured")),
        get("evmAuthorizationWindow"),
        (v) => v,
        escrowAddress ? rest + "/qorechain/pqc/v1/evm_window/" + escrowAddress : "not queried: product escrow address not configured",
        checkedAt,
      ),
    },
  };
  return {
    telemetry,
    raw: {
      crossvmParams: crossvm.ok ? crossvm.value : null,
      wasmParams: wasm.ok ? wasm.value : null,
      resources,
      blockHeader: header,
    },
  };
}
