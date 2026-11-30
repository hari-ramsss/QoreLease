# QoreLease judging demo

Run from the repository root in a Linux or WSL terminal:

```sh
npm run demo --prefix services/provider-adapter
```

Open the printed URL, normally [http://127.0.0.1:4173](http://127.0.0.1:4173).
The demo uses Node, Cargo, Foundry, and Anvil. On a fresh checkout, follow the
[test setup](TEST_PLAN.md#run-the-local-booking-demo) first. If port 4173 is
busy, append `-- 4174` to the command. Keep the terminal open during the demo.

## Two-minute walkthrough

1. Click **Run local demo**. Provider A publishes 100 units of invoice
   extraction capacity. Buyer A reserves 70 and locks 70 mock fUSD.
2. Show **Buyer requests**. Buyer B asks for 50 when only 30 remain. The
   local EVM transaction reverts, and the buyer's fUSD balance and allowance
   are unchanged.
3. Open **Delivery evidence**. The provider extracted 70 sample invoices
   over HTTP. Two test monitor identities each measured the workload and
   signed their report. Expand the reports to see their metrics and signatures.
4. Open **Settlement**. The local Solidity escrow verified the agreement,
   paid 70 mock fUSD, and finalized the reservation through the Native mock.
   Expand the receipts for the job ID and transaction hashes.
5. Show **Rollback checks** and use **Check status** under Diana testnet.
   The rollback and partial-refund checks come from the Foundry suite.
   Diana status is a separate public read. The demo uses temporary local
   accounts, a stateful Native mock and mock fUSD. The separate Rust test
   uses mocked staking and exercises the real registry logic.

The local demo is repeatable and requires no wallet or signatures from the
presenter. To stop it, press Ctrl+C in the terminal that launched it.

## Live Diana milestone

[Proposal #58](https://api-testnet.qore.host/cosmos/gov/v1/proposals/58)
covers the staking probe upload. For the live test, first verify governance
approval and the stored code, then follow the
[deployment runbook](DEPLOYMENT_RUNBOOK.md). The deployed registry, bridge
allowlist, account authorization window, fUSD and full cross-VM receipts
are separate integration evidence.
