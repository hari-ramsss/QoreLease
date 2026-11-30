const element = (id) => document.getElementById(id);
const set = (id, value) => { element(id).textContent = value; };
const pill = (id, label, state) => {
  set(id, label);
  element(id).className = `pill ${state}`;
};
const show = (id) => { element(id).hidden = false; };

const run = element("run");
let hasResults = false;

run.addEventListener("click", async () => {
  run.disabled = true;
  set("status", hasResults ? "Running again. The previous run is shown below until this one finishes."
    : "Running the registry and escrow checks, invoice workload, and settlement…");
  try {
    const response = await fetch("/api/demo", { method: "POST" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    set("available", result.availableAfterRejection);
    set("reserved", result.reserved);
    set("total", result.capacity);
    element("capacity").max = result.capacity;
    element("capacity").value = result.reserved;
    element("capacity").setAttribute("aria-valuetext", `${result.reserved} of ${result.capacity} units reserved`);
    set("bond", `Native registry test after finalization · ${result.bondAvailableUqor} uqor available, ${result.bondLockedUqor} uqor locked.`);
    pill("buyer-a", "Reserved", "ok");
    pill("buyer-b", "Rejected", "warn");
    set("buyer-balance", `Buyer B’s mock fUSD balance stayed at ${result.buyerBefore} (before) and ${result.buyerAfter} (after). Allowance was unchanged.`);

    set("delivered", result.completedUnits);
    set("failed", result.failedUnits);
    set("latency", `${result.p95LatencyMs} ms`);
    set("reports", JSON.stringify(result.monitors, null, 2));
    show("report-details");
    element("monitor-placeholder").hidden = true;
    pill("settlement-state", "Settled locally", "ok");
    set("paid", result.providerPaid);
    set("held", `${result.held} fUSD`);
    set("remaining", `${result.escrowAfterSettlement} fUSD`);
    set("receipts", [
      `Job: ${result.jobId}`,
      `Booking: ${result.bookingHash}`,
      `Rejected booking: ${result.rejectedHash}`,
      `Settlement: ${result.settlementHash}`,
      `Settlement block: ${result.settlementBlock}`,
    ].join("\n"));
    show("receipt-details");
    element("receipt-placeholder").hidden = true;
    set("rollback", "Foundry checks passed with the stateful Native mock.");
    const checks = [
      "Overbooking reverted the fUSD transfer and preserved available capacity.",
      "A forced EVM revert rolled back the Native mock reservation.",
      "A partial delivery paid for delivered units and refunded the remainder.",
    ];
    element("checks").replaceChildren(...checks.map((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }));
    show("checks");
    hasResults = true;
    set("status", "Local run complete. Inspect the reports and transaction receipts below.");
    set("run", "Run demo again");
  } catch (error) {
    set("status", hasResults ? `${error.message} The previous run is still shown.` : error.message);
  } finally {
    run.disabled = false;
  }
});

const refresh = element("refresh");
refresh.addEventListener("click", async () => {
  refresh.disabled = true;
  set("network-status", "Reading Diana’s public endpoints…");
  try {
    const response = await fetch("/api/diana");
    if (!response.ok) throw new Error("Diana status could not be loaded.");
    const result = await response.json();
    set("chain", result.chainId ? `${result.chainId} / ${result.height}` : "Unavailable");
    set("targets", result.allowlistedTargets ?? "Unavailable");
    set("bridge", result.precompileActive === null || result.bridgeEnabled === null
      ? "Unavailable" : result.precompileActive && result.bridgeEnabled ? "Enabled" : "Disabled");
    const proposal = result.proposal?.replace(/^PROPOSAL_STATUS_/, "").replaceAll("_", " ").toLowerCase();
    const deadline = proposal === "voting period" ? ` · ${new Date(result.votingEnds).toLocaleString(undefined, {
      dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
    })} UTC` : "";
    set("proposal", proposal ? proposal + deadline : "Unavailable");
    show("network");
    set("network-status", result.chainId ? "Public Diana status. The booking above runs locally."
      : "Diana could not be reached. The local demo is available.");
  } catch (error) {
    set("network-status", error.message);
  } finally {
    refresh.disabled = false;
  }
});
