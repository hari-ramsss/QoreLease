import assert from "node:assert/strict";
import test from "node:test";
import { getDianaTelemetry } from "./diana-telemetry.mjs";

const params = {
  latestBlock: { sdk_block: { header: { chain_id: "qorechain-diana", height: "123", time: "2026-12-01T00:00:00Z" } } },
  crossvmParams: { enabled: false, bridge_allowed_targets: [], bridge_target_pins: [] },
  wasmParams: { params: { code_upload_access: { permission: "Nobody" }, instantiate_default_permission: "Everybody" } },
  circuitBreaker: { disabled_list: ["/cosmwasm.wasm.v1.MsgStoreCode"] },
  proposal58: { proposal: { status: "PROPOSAL_STATUS_REJECTED", failed_reason: "not enough votes" } },
  govParams: { params: { min_deposit: [{ denom: "uqor", amount: "10000000" }] } },
  evmParams: { params: { active_static_precompiles: ["0x0000000000000000000000000000000000000901"] } },
};

function fetchFor(base, { fail = new Set(), chainId = "0x2648" } = {}) {
  return async (url) => {
    const path = url.startsWith(base) ? url.slice(base.length) : "rpc";
    if (fail.has(path)) throw new Error("simulated endpoint outage");
    if (path === "rpc") return { ok: true, json: async () => ({ result: chainId }) };
    const key = Object.entries({
      "/cosmos/base/tendermint/v1beta1/blocks/latest": "latestBlock",
      "/qorechain/crossvm/v1/params": "crossvmParams",
      "/cosmwasm/wasm/v1/codes/params": "wasmParams",
      "/cosmos/circuit/v1/disable_list": "circuitBreaker",
      "/cosmos/gov/v1/proposals/58": "proposal58",
      "/cosmos/gov/v1/params/voting": "govParams",
      "/cosmos/evm/vm/v1/params": "evmParams",
    }).find(([route]) => route === path)?.[1];
    if (!key) throw new Error("unexpected path: " + path);
    return { ok: true, json: async () => params[key] };
  };
}

test("live false values remain false and chain ID comes from RPC", async () => {
  const base = "https://telemetry-false.test";
  const { telemetry } = await getDianaTelemetry({ restBase: base, evmRpc: "https://rpc-false.test", fetchImpl: fetchFor(base) });
  assert.deepEqual(telemetry.metrics.crossvmEnabled.value, false);
  assert.equal(telemetry.metrics.crossvmEnabled.status, "live");
  assert.equal(telemetry.metrics.evmChainId.value, 9800);
  assert.equal(telemetry.metrics.allowedTargets.value.length, 0);
  assert.equal(telemetry.metrics.evmAuthorizationWindow.status, "unavailable");
});

test("failed reads expose null instead of a default chain ID", async () => {
  const base = "https://telemetry-unavailable.test";
  const { telemetry } = await getDianaTelemetry({
    restBase: base,
    evmRpc: "https://rpc-unavailable.test",
    fetchImpl: fetchFor(base, { fail: new Set(["rpc"]) }),
  });
  assert.equal(telemetry.metrics.evmChainId.value, null);
  assert.equal(telemetry.metrics.evmChainId.status, "unavailable");
});

test("a later endpoint failure preserves the last successful value as stale", async () => {
  const base = "https://telemetry-stale.test";
  const first = await getDianaTelemetry({ restBase: base, evmRpc: "https://rpc-stale.test", fetchImpl: fetchFor(base) });
  assert.equal(first.telemetry.metrics.crossvmEnabled.status, "live");
  const second = await getDianaTelemetry({
    restBase: base,
    evmRpc: "https://rpc-stale.test",
    fetchImpl: fetchFor(base, { fail: new Set(["/qorechain/crossvm/v1/params"]) }),
  });
  assert.equal(second.telemetry.metrics.crossvmEnabled.value, false);
  assert.equal(second.telemetry.metrics.crossvmEnabled.status, "stale");
  assert.ok(second.telemetry.metrics.crossvmEnabled.observedAt);
});
