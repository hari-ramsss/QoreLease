# QoreLease provider adapter and monitor

The adapter reads the Native reservation and slot before dispatching a fixed
invoice extraction workload. It checks job and slot terms, provider, service,
capacity, and time window. The local API extracts invoice ID, vendor, and total
from source text. Each monitor independently requests that fixed workload and
signs its observations for the configured escrow.

## Run locally

Node.js 22.6 or later is required.

```sh
npm ci
npm test
npm run e2e
```

The demo uses an in-memory reservation, a localhost invoice API, and two
temporary EVM signing identities. It produces signed reports and settlement
calldata for a local target. The Foundry suite exercises payout, refund, and
bridge rollback with mock contracts.

Run `npm run demo` for the [browser judging demo](../../docs/DEMO.md).
It uses Anvil and relays the signed reports to a local Solidity escrow.

## Use after deployment

Run one monitor process per independently operated identity. Each job
configuration JSON contains `target` (`chainId` and `escrow`), `restUrl`,
`registry` (the deployed Native address), `endpoint` (the OpenAI-compatible
invoice API URL), and `job` (the [Job fields](src/types.ts)). Use the job ID,
job and slot terms hashes, timing, service type and units of the real
reservation. The endpoint must serve the same fixed workload to both monitors.
Monitor observations are separate measurement calls. They do not increase the
number of units the escrow can pay for.

Configure each process's EVM signing key locally through
`QORELEASE_MONITOR_PRIVATE_KEY`. The escrow administrator must authorize the
corresponding public address. Each operator runs:

```sh
npm run --silent monitor -- observe job.json > monitor-a.json
```

A relayer prepares `settleWithEvidence` calldata for the escrow using the two
signed reports:

```sh
npm run --silent monitor -- encode monitor-a.json monitor-b.json
```

Both commands perform reads and local signing or encoding. Submit the encoded
transaction through the configured EVM signing flow before the job deadline.
Allow enough time for measurements and settlement before the window closes.
See the [monitoring decision](../../docs/decisions/ADR-0004-monitor-quorum.md)
for how SLA failure and corroboration affect payment.
