# QoreLease — Final Demo Script (< 3 Minutes)

**Goal:** Show how QoreLease solves AI capacity double-booking and unverified SLAs using QoreChain's EVM + Native CosmWasm architecture, with honest separation between local Anvil execution and live Diana read-only telemetry.

---

## Pre-Flight Setup (Before Recording)

1. Start the local adapter demo & Diana telemetry proxy:
   ```powershell
   npm run demo --prefix services/provider-adapter
   ```
2. Start the frontend dev server in a second terminal:
   ```powershell
   npm run dev --prefix apps/web
   ```
3. Open `http://localhost:5173` in a clean browser window.

---

## Walkthrough (2:30 – 2:50)

### 0:00 – 0:30 | The Problem & Hero Sprint (`Overview`)
- **Action:** Show the landing Hero (`Reserve AI capacity. Settle on measured delivery.`). Toggle the buyer priority pills (`Lowest latency`, `Most capacity`, `Lowest price`) to show live re-ranking across `Swift`, `Atlas`, and `Lean`.
- **Narration:** *"AI agents buying metered API capacity face two problems: providers can double-book the same pool across apps, and buyers have no deterministic recourse if SLAs fail. QoreLease separates authority cleanly: Native CosmWasm owns capacity and QOR bonds; EVM holds fUSD escrow and settles verified delivery."*

### 0:30 – 1:10 | Cross-VM Dual-Lane Trace (`#cross-vm-stage`)
- **Action:** Click **Inspect Cross-VM Flow** and step through **01 -> 04**:
  1. Buyer creates & funds fUSD escrow.
  2. `0x0901` bridge reserves Native capacity + locks QOR bond atomically.
  3. Second buyer requests 50u when 30u remain -> Native rejects -> EVM reverts with `0.00 fUSD` retained.
  4. Two monitors sign EIP-712 delivery metrics -> EVM settles payout and Native releases bond.

### 1:10 – 2:00 | Live Local Anvil Execution (`Buyer` Workspace)
- **Action:** Click **Buyer** in the top bar, scroll to **Local EVM mock transaction · Anvil chain 31337**, and click **Run local EVM demo**.
- **Narration:** *"This triggers real local Solidity and Anvil transactions: a provider-signed EIP-712 offer locks 70 of 100 units, a second 50-unit overbooking attempt reverts with the buyer's allowance and balance unchanged, the adapter executes 70 invoice extractions, and two independent monitor signatures settle 70 fUSD to the authorized payout address."*
- Point out the separate **Booking**, **Overbook (reverted)**, and **Settlement** transaction hashes.

### 2:00 – 2:35 | Provider, Monitors & Live Diana Telemetry
- **Action:** Briefly click **Monitors** (show dual EIP-712 quorum & `EventFeed`), then click **Diana 9800**.
- **Narration:** *"We distinguish local execution from live testnet state. The Diana panel queries `api-testnet.qore.host` and `evm-testnet.qore.host` read-only: chain `qorechain-diana` (EVM 9800), Cross-VM enabled with `0x0901` active, while `MsgStoreCode` remains circuit-broken (`Nobody` upload permission) and Proposal #58 was rejected—so live gates G0-A through G0-E are tracked transparently as open."*
