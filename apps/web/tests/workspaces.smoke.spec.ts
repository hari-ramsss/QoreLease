import { expect, test } from "@playwright/test";

const observedAt = "2026-12-01T00:00:00.000Z";
const metric = <T,>(value: T | null, status: "live" | "stale" | "unavailable" = "live") => ({
  value,
  status,
  observedAt: value === null ? null : observedAt,
  endpoint: "mock://diana-read-only",
  error: value === null ? "Not configured in smoke fixture" : null,
});

const telemetryFixture = {
  checkedAt: observedAt,
  network: "qorechain-diana",
  restBase: "mock://diana-rest",
  evmRpc: "mock://diana-evm",
  metrics: {
    nativeChainId: metric("qorechain-diana"),
    latestHeight: metric("11048055"),
    latestBlockTime: metric(observedAt),
    evmChainId: metric(9800),
    crossvmEnabled: metric(true),
    allowedTargets: metric(["cosmwasm:qor1sample"]),
    targetPins: metric([{ target: "cosmwasm:qor1sample", code_id: "868", history_len: "1" }]),
    codeUploadPermission: metric("Nobody"),
    instantiatePermission: metric("Everybody"),
    circuitDisabledList: metric(["/cosmwasm.wasm.v1.MsgStoreCode"]),
    proposal58: metric({ status: "PROPOSAL_STATUS_REJECTED", reason: "Not enough votes", votingEndsAt: null }),
    activeEvmPrecompiles: metric(["0x0000000000000000000000000000000000000901"]),
    governanceVotingParams: metric({ min_deposit: [{ denom: "uqor", amount: "10000000" }] }),
    evmAuthorizationWindow: metric(null, "unavailable"),
  },
};

const localDemoFixture = {
  source: "local-evm-mock-transaction",
  chainId: 31337,
  escrowAddress: "0x1111111111111111111111111111111111111111",
  capacity: 100,
  reserved: 70,
  availableAfterRejection: 30,
  rejectedUnits: 50,
  buyerBefore: "1000",
  buyerAfter: "1000",
  allowanceUnchanged: true,
  held: "70",
  providerPaid: "70",
  escrowAfterSettlement: "0",
  jobId: "0x" + "ab".repeat(32),
  bookingHash: "0x" + "01".repeat(32),
  rejectedHash: "0x" + "02".repeat(32),
  settlementHash: "0x" + "03".repeat(32),
  settlementBlock: "17",
  providerAuthorization: {
    providerId: "provider-swift-01",
    slotId: "slot-demo",
    providerPayout: "0x2222222222222222222222222222222222222222",
    pricePerUnit: "1",
    maxUnits: 100,
    acceptedUnits: 70,
    termsHash: "0x" + "11".repeat(32),
    slotTermsHash: "0x" + "22".repeat(32),
    startTime: "1",
    endTime: "900",
    minSuccessBps: 9800,
    maxP95LatencyMs: 800,
    expiration: "900",
    nonce: "0",
    domainChainId: 31337,
    verifyingContract: "0x1111111111111111111111111111111111111111",
    signature: "0x" + "44".repeat(65),
  },
  completedUnits: 70,
  failedUnits: 0,
  p95LatencyMs: 320,
  monitors: [1, 2].map((index) => ({
    monitor: "0x" + String(index).repeat(40),
    report: { attemptedUnits: 70, deliveredUnits: 70, p95LatencyMs: 320, resultsHash: "0x" + "55".repeat(32) },
    signature: "0x" + "66".repeat(65),
  })),
  forcedRollback: true,
  partialRefundVerified: true,
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/diana", (route) => route.fulfill({ json: telemetryFixture }));
  await page.route("**/api/demo", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(localDemoFixture),
  }));
});

test("principal workspaces are reachable and identify their evidence source", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Reserve AI capacity. Settle on measured delivery." })).toBeVisible();
  await expect(page.getByText("Rank sample provider offers by buyer priority")).toBeVisible();

  await page.getByRole("button", { name: "Buyer", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Compare sample offers and inspect settlement evidence" })).toBeVisible();
  await expect(page.getByTestId("local-evm-demo")).toContainText("This is not a Diana transaction");
  await page.getByRole("button", { name: "Create Local UI Simulation" }).click();
  await expect(page.getByText("UI Sim · Reserved")).toBeVisible();

  await page.getByRole("button", { name: "Provider", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Provider collateral, staking eligibility, and slot inventory" })).toBeVisible();
  await expect(page.getByText("Published Native slots")).toBeVisible();
  await page.getByRole("button", { name: "Create Local Simulated Slot" }).click();
  await expect(page.getByTestId("local-simulated-slot-count")).toHaveText("1");

  await page.getByRole("button", { name: "Monitors", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Signed observations and settlement receipts" })).toBeVisible();
  await expect(page.getByText("Sample monitor A")).toBeVisible();
  await expect(page.getByText("Live Diana QoreLease events: unavailable.")).toBeVisible();

  await page.getByRole("button", { name: "Diana 9800", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Observed network state and deployment gates" })).toBeVisible();
  await expect(page.getByText("11048055")).toBeVisible();
  await expect(page.getByText("Nobody")).toBeVisible();
  await expect(page.getByText("Proposal #58 · historical staking-probe upload")).toBeVisible();
});

test("Buyer workspace displays the local EVM execution receipt separately", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Buyer", exact: true }).click();
  await page.getByRole("button", { name: "Run local EVM demo" }).click();
  await expect(page.getByText("Provider authorization accepted by local EVM contract")).toBeVisible();
  await expect(page.getByText("Anvil chain 31337")).toBeVisible();
  await expect(page.getByText(/Monitor 1 · locally generated EIP-712 signature/)).toBeVisible();
  await expect(page.getByText(/Settlement receipt/)).toBeVisible();
});
