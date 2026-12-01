import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, ShieldCheck } from "lucide-react";
import { BarList } from "@/components/uibrik/bar-list/bar-list";
import { SplitBar } from "@/components/uibrik/split-bar/split-bar";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { JOB_STATUSES } from "@/data/statuses";
import { LocalEvmDemoPanel } from "@/components/LocalEvmDemoPanel";
import type { LocalEvmDemoResult, ProviderOffer, SimJob } from "@/types/qorelease";

interface BuyerWorkspaceProps {
  offers: ProviderOffer[];
  selectedOfferId: string;
  onSelectOffer: (offerId: string) => void;
  jobs: SimJob[];
  onReserveJob: (
    offer: ProviderOffer,
    units: number,
    minSuccessBps: number,
    maxP95Ms: number
  ) => void;
  onAdvanceJob: (jobId: string, simulateSlaBreach?: boolean) => void;
  onResetDemo: () => void;
  localEvmDemo: LocalEvmDemoResult | null;
  localEvmDemoError: string | null;
  localEvmDemoRunning: boolean;
  onRunLocalEvmDemo: () => void;
}

export function BuyerWorkspace({
  offers,
  selectedOfferId,
  onSelectOffer,
  jobs,
  onReserveJob,
  onAdvanceJob,
  onResetDemo,
  localEvmDemo,
  localEvmDemoError,
  localEvmDemoRunning,
  onRunLocalEvmDemo,
}: BuyerWorkspaceProps) {
  const selectedOffer =
    offers.find((o) => o.id === selectedOfferId) ?? offers[0];

  const [units, setUnits] = useState<number>(70);
  const [minSuccessBps, setMinSuccessBps] = useState<number>(9800);
  const [maxP95Ms, setMaxP95Ms] = useState<number>(800);
  const [rejectionNotice, setRejectionNotice] = useState<string | null>(null);

  const barGroups = useMemo(
    () => [
      {
        value: "capacity",
        label: "Free Units",
        items: offers.map((o) => ({
          label: `${o.archetype} (${o.providerId})`,
          value: o.availableUnits,
        })),
      },
      {
        value: "latency",
        label: "p95 Latency (ms)",
        items: offers.map((o) => ({
          label: `${o.archetype} (${o.providerId})`,
          value: o.p95LatencyMs,
        })),
      },
      {
        value: "bond",
        label: "Free Bond (k uQOR)",
        items: offers.map((o) => ({
          label: `${o.archetype} (${o.providerId})`,
          value: Math.round(o.bondAvailableUqor / 1000),
        })),
      },
    ],
    [offers]
  );

  const handleReserveClick = () => {
    if (!selectedOffer) return;
    if (units <= 0) {
      setRejectionNotice("Requested units must be greater than zero.");
      return;
    }
    if (units > selectedOffer.availableUnits) {
      setRejectionNotice(
        `Local UI simulation only: ${selectedOffer.slotId} shows ${selectedOffer.availableUnits}u available, but ${units}u were requested. No chain call was made and no funds moved.`
      );
      return;
    }
    const bondNeeded = units * selectedOffer.bondPerUnitUqor;
    if (bondNeeded > selectedOffer.bondAvailableUqor) {
      setRejectionNotice(
        `Local UI simulation only: ${selectedOffer.providerId} lacks ${bondNeeded.toLocaleString()} uQOR in the sample balance. No chain call was made and no funds moved.`
      );
      return;
    }
    setRejectionNotice(null);
    onReserveJob(selectedOffer, units, minSuccessBps, maxP95Ms);
  };

  const escrowTotal = selectedOffer
    ? (units * selectedOffer.pricePerUnitFusd).toFixed(2)
    : "0.00";
  const bondNeeded = selectedOffer
    ? units * selectedOffer.bondPerUnitUqor
    : 0;

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">Buyer Procurement</p>
          <h1 className="t-h2 mt-2 text-foreground">
            Compare sample offers and inspect settlement evidence
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Browser controls marked Local UI simulation change browser state. Run the Anvil demo below for actual local EVM transactions.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setRejectionNotice(null);
            onResetDemo();
          }}
        >
          <RotateCcw className="size-4" />
          Reset Local State
        </button>
      </div>

      <LocalEvmDemoPanel
        result={localEvmDemo}
        error={localEvmDemoError}
        running={localEvmDemoRunning}
        onRun={onRunLocalEvmDemo}
      />

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Offer Comparison & Capacity */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <BarList
            title="Provider Offers"
            groups={barGroups}
            unit="across active slots"
            showShare
            className="max-w-none"
            onSelect={(item) => {
              const match = offers.find((o) =>
                item.label.includes(o.providerId)
              );
              if (match) {
                setRejectionNotice(null);
                onSelectOffer(match.id);
              }
            }}
          />

          {selectedOffer && (
            <SplitBar
              title={`${selectedOffer.archetype} Slot Inventory (${selectedOffer.slotId})`}
              total={selectedOffer.totalUnits}
              className="max-w-none"
              items={[
                {
                  label: "Reserved / Consumed",
                  value:
                    selectedOffer.totalUnits - selectedOffer.availableUnits,
                  color: "var(--chart-1)",
                },
                {
                  label: "Pending Request",
                  value: Math.min(units, selectedOffer.availableUnits),
                  color: "var(--chart-2)",
                },
              ]}
            />
          )}
        </div>

        {/* Right: Booking Brief & Active Jobs */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="t-label text-muted-foreground">Booking Brief</p>
                <h2 className="t-h3 mt-1 text-foreground">
                  {selectedOffer?.archetype} · {selectedOffer?.providerId}
                </h2>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {selectedOffer?.source === "sample-fixture"
                    ? "Sample offer fixture · no provider signature or Native registration is attached."
                    : "Locally created slot simulation · not published to the Native registry."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {offers.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setRejectionNotice(null);
                      onSelectOffer(o.id);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                      o.id === selectedOffer?.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {o.archetype}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Requested Units
                </span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={units}
                  onChange={(e) => {
                    setRejectionNotice(null);
                    setUnits(Math.max(0, Number(e.target.value)));
                  }}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Min Success (bps)
                </span>
                <input
                  type="number"
                  min={5000}
                  max={10000}
                  step={50}
                  value={minSuccessBps}
                  onChange={(e) => setMinSuccessBps(Number(e.target.value))}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Max p95 Latency (ms)
                </span>
                <input
                  type="number"
                  min={100}
                  max={5000}
                  step={50}
                  value={maxP95Ms}
                  onChange={(e) => setMaxP95Ms(Number(e.target.value))}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 px-4 py-3 text-[13px]">
              <div className="flex flex-wrap gap-6">
                <div>
                  <span className="text-muted-foreground">EVM Escrow</span>
                  <p className="font-mono text-sm font-semibold tabular text-foreground">
                    {escrowTotal} fUSD
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Required Bond</span>
                  <p className="font-mono text-sm font-semibold tabular text-foreground">
                    {bondNeeded.toLocaleString()} uQOR
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Slot Available</span>
                  <p className="font-mono text-sm font-semibold tabular text-foreground">
                    {selectedOffer?.availableUnits ?? 0} units
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setUnits((selectedOffer?.availableUnits ?? 0) + 20);
                  }}
                >
                  Test Overbook
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleReserveClick}
                >
                  Create Local UI Simulation
                </button>
              </div>
            </div>

            {rejectionNotice && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-[13px] text-foreground"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <div>
                  <p className="font-medium text-destructive">
                    Reservation Reverted (Fail-Closed)
                  </p>
                  <p className="mt-1 text-muted-foreground">{rejectionNotice}</p>
                </div>
              </div>
            )}
          </div>

          {/* Reservations & Settlement Receipts */}
          <div className="rounded-xl border border-border bg-card p-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="t-label text-muted-foreground">
                  Local UI Simulations
                </p>
                <h2 className="t-h3 mt-1 text-foreground">
                  {jobs.length} {jobs.length === 1 ? "job" : "jobs"} in session
                </h2>
              </div>
            </div>

            {jobs.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No browser simulation jobs yet. Use the Local EVM demo above to run the actual local contract flow.
              </p>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                {jobs.map((job) => (
                  <div
                    key={job.jobId}
                    className="rounded-lg border border-border bg-background p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">
                            {job.archetype} · {job.units} units
                          </span>
                          <span className="font-mono text-[13px] text-muted-foreground">
                            {job.jobId.slice(0, 10)}...{job.jobId.slice(-4)}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[13px] text-muted-foreground">
                          Simulated escrow {job.totalEscrowFusd.toFixed(2)} fUSD · simulated bond{" "}
                          {job.bondLockedUqor.toLocaleString()} uQOR · {job.createdAt}
                        </p>
                      </div>

                      <StatusBadge
                        status={job.state}
                        statuses={JOB_STATUSES}
                        size="sm"
                      />
                    </div>

                    {job.state === "reserved" ? (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => onAdvanceJob(job.jobId, false)}
                        >
                          <CheckCircle2 className="size-4" />
                          Simulate Clean Delivery in UI
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => onAdvanceJob(job.jobId, true)}
                        >
                          <ShieldCheck className="size-4" />
                          Simulate SLA Breach in UI (70% + Slash)
                        </button>
                      </div>
                    ) : (
                      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-[13px] sm:grid-cols-4">
                        <div>
                          <span className="text-muted-foreground">Delivered</span>
                          <p className="font-mono font-medium tabular text-foreground">
                            {job.deliveredUnits}/{job.units} u
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Observed p95</span>
                          <p className="font-mono font-medium tabular text-foreground">
                            {job.observedP95Ms} ms
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Provider Paid</span>
                          <p className="font-mono font-medium tabular text-foreground">
                            {job.providerPaidFusd.toFixed(2)} fUSD
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Buyer Refunded</span>
                          <p className="font-mono font-medium tabular text-foreground">
                            {job.buyerRefundedFusd.toFixed(2)} fUSD
                            {job.bondSlashedUqor > 0
                              ? ` · -${job.bondSlashedUqor.toLocaleString()} uQOR`
                              : ""}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
