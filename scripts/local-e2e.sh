#!/usr/bin/env bash
# Run the QoreLease demo with local mocks for Diana and the workload.
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.cargo/bin:$HOME/.foundry/bin:$PATH"

for tool in cargo forge; do
  if ! command -v "$tool" >/dev/null; then
    printf 'Missing %s. See docs/TEST_PLAN.md for local setup.\n' "$tool" >&2
    exit 1
  fi
done

if command -v node >/dev/null; then
  node_bin=node
elif command -v node.exe >/dev/null; then
  node_bin=node.exe
else
  printf 'Node.js 22.6 or later is required.\n' >&2
  exit 1
fi
if ! "$node_bin" --experimental-strip-types -e '' >/dev/null; then
  printf 'Use Node.js 22.6 or later with TypeScript type stripping support.\n' >&2
  exit 1
fi

echo "=== QoreLease local booking demo (mocked chain and token) ==="
echo "=== Native registry: reserve capacity, reject overbooking, finalize ==="
cd "$repo_root/contracts/qorelease-registry"
cargo test --locked --test e2e_native

echo "=== EVM escrow: inspect booking balances and rollback with a mocked bridge ==="
cd "$repo_root/contracts/evm"
forge test -vv --match-path 'test/QoreLeaseEscrow.t.sol'

echo "=== Provider adapter: run a local HTTP workload and produce mock delivery reports ==="
cd "$repo_root/services/provider-adapter"
"$node_bin" --experimental-strip-types --test src/adapter.test.ts
"$node_bin" --experimental-strip-types src/e2e.ts

echo "=== LOCAL E2E COMPLETE (no Diana transactions) ==="
