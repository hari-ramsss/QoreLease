#!/usr/bin/env node
/** Read-only Diana telemetry and optional unsigned allowlist proposal preview. */

import { getDianaTelemetry } from "../services/provider-adapter/src/diana-telemetry.mjs";

function parseArg(flag) {
  const index = process.argv.indexOf(flag);
  return index < 0 || index + 1 >= process.argv.length ? undefined : process.argv[index + 1];
}

function requireLiveValue(telemetry, name) {
  const metric = telemetry.metrics[name];
  if (!metric || metric.status !== "live") {
    throw new Error("Cannot prepare proposal: current " + name + " is " + (metric?.status ?? "unavailable"));
  }
  return metric.value;
}

async function main() {
  const { telemetry, raw } = await getDianaTelemetry();
  console.log(JSON.stringify(telemetry, null, 2));

  const targetContract = parseArg("--allow-target");
  const codeId = parseArg("--code-id");
  const historyLen = parseArg("--history-len");
  const authority = parseArg("--authority");
  if (!targetContract && !codeId && !historyLen && !authority) return;
  if (!targetContract || !codeId || !historyLen || !authority) {
    throw new Error("Proposal preview requires --allow-target, --code-id, --history-len and --authority.");
  }

  requireLiveValue(telemetry, "crossvmEnabled");
  const current = raw.crossvmParams;
  const gov = requireLiveValue(telemetry, "governanceVotingParams");
  const minDeposit = gov.min_deposit?.[0];
  if (!minDeposit?.denom || !minDeposit?.amount) {
    throw new Error("Live governance response did not include the minimum proposal deposit.");
  }
  const target = targetContract.startsWith("cosmwasm:")
    ? targetContract
    : "cosmwasm:" + targetContract;
  const targets = current.bridge_allowed_targets ?? [];
  const pins = current.bridge_target_pins ?? [];
  const updatedTargets = Array.from(new Set([...targets, target]));
  const updatedPins = [
    ...pins.filter((pin) => pin.target !== target),
    {
      target,
      code_id: String(codeId),
      history_len: String(historyLen),
      svm_code_hash: null,
      svm_deploy_slot: "0",
    },
  ];
  const proposal = {
    messages: [{
      "@type": "/qorechain.crossvm.v1.MsgUpdateParams",
      authority,
      params: {
        ...current,
        bridge_allowed_targets: updatedTargets,
        bridge_target_pins: updatedPins,
      },
    }],
    metadata: "",
    deposit: minDeposit.amount + minDeposit.denom,
    title: "Allowlist QoreLease registry " + target,
    summary: "Unsigned preview only. Add " + target + " (code_id=" + codeId
      + ", history_len=" + historyLen + ") while preserving every other live Cross-VM parameter.",
  };
  console.log("\n--- UNSIGNED PROPOSAL PREVIEW (NOT SUBMITTED) ---");
  console.log(JSON.stringify(proposal, null, 2));
}

main().catch((error) => {
  console.error("Preflight failed:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
