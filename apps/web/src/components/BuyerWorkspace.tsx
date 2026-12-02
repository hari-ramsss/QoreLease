import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import { BarList } from "@/components/uibrik/bar-list/bar-list";
import { SplitBar } from "@/components/uibrik/split-bar/split-bar";
import { LiveDianaEscrowPanel } from "@/components/LiveDianaEscrowPanel";
import type { DianaWalletState } from "@/hooks/useDianaWallet";
import type { SignedProviderOfferPayload } from "@/lib/escrowAbi";
import type { ProviderOffer, SimJob } from "@/types/qorelease";

interface BuyerWorkspaceProps {
  wallet: DianaWalletState;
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
  preSignedOffers?: Record<string, SignedProviderOfferPayload>;
  onGoToSettlement?: () => void;
}

export function BuyerWorkspace({
  wallet,
  offers,
  selectedOfferId,
  onSelectOffer,
  onReserveJob,
  onResetDemo,
  preSignedOffers,
  onGoToSettlement,
}: BuyerWorkspaceProps) {
  const selectedOffer =
    offers.find((o) => o.id === selectedOfferId) ?? offers[0];

  const [units, setUnits] = useState<number>(2);
  const [minSuccessBps, setMinSuccessBps] = useState<number>(9800);
  const [maxP95Ms, setMaxP95Ms] = useState<number>(800);
  const [rejectionNotice, setRejectionNotice] = useState<string | null>(null);

  const barGroups = useMemo(
    () => [
      {
        value: "capacity",
        label: "Free Units",
        items: offers.map((o) => ({
          label: `${o.archetype} (${o.providerId} · ${o.slotId})`,
          value: o.availableUnits,
        })),
      },
      {
        value: "latency",
        label: "p95 Latency (ms)",
        items: offers.map((o) => ({
          label: `${o.archetype} (${o.providerId} · ${o.slotId})`,
          value: o.p95LatencyMs,
        })),
      },
      {
        value: "bond",
        label: "Free Bond (k uQOR)",
        items: offers.map((o) => ({
          label: `${o.archetype} (${o.providerId} · ${o.slotId})`,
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
        `Insufficient slot capacity: ${selectedOffer.slotId} has ${selectedOffer.availableUnits}u available, but ${units}u were requested.`
      );
      return;
    }
    const bondNeeded = units * selectedOffer.bondPerUnitUqor;
    if (bondNeeded > selectedOffer.bondAvailableUqor) {
      setRejectionNotice(
        `Insufficient provider bond: ${selectedOffer.providerId} requires ${bondNeeded.toLocaleString()} uQOR for this booking.`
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
          <p className="t-label text-muted-foreground">Buyer Procurement · Diana 9800</p>
          <h1 className="t-h2 mt-2 text-foreground">
            Compare capacity offers &amp; execute live Cross-VM escrow
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Connect QoreX or MetaMask to approve fUSD, create an on-chain job, and lock Native CosmWasm capacity via 0x0901.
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
          Reset UI Preview
        </button>
      </div>

      {/* Step 1: Marketplace Listings */}
      <div className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <p className="t-label text-muted-foreground">
            Step 1 · Choose a Provider Listing ({offers.length} available)
          </p>
          <span className="font-mono text-[11px] text-muted-foreground">
            Click a listing to configure &amp; reserve
          </span>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {offers.map((o) => {
            const isSelected = o.id === selectedOffer?.id;
            const hasQuote = Boolean(
              preSignedOffers?.[`${o.providerId}:${o.slotId}`] ??
                preSignedOffers?.[o.providerId]
            );
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setRejectionNotice(null);
                  onSelectOffer(o.id);
                }}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card hover:bg-secondary/40"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {o.archetype} · {o.providerId}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] ${
                        hasQuote
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {hasQuote && <CheckCircle2 className="size-3" />}
                      {hasQuote ? "Quote Signed" : "Needs Quote"}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[12px] text-muted-foreground">
                    {o.slotId}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 font-mono text-[12px]">
                  <span className="text-foreground">
                    {o.pricePerUnitFusd.toFixed(2)} fUSD/u
                  </span>
                  <span className="text-muted-foreground">
                    {o.availableUnits}/{o.totalUnits} u · {o.p95LatencyMs} ms
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Configure Order & Capacity Comparison */}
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
              const match =
                offers.find((o) => item.label.includes(o.slotId)) ??
                offers.find((o) => item.label.includes(o.providerId));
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
                <p className="t-label text-muted-foreground">Configure AI Compute Order</p>
                <h2 className="t-h3 mt-1 text-foreground">
                  {selectedOffer?.archetype} · {selectedOffer?.providerId}
                </h2>
                <p className="mt-1 font-mono text-[12px] text-muted-foreground">
                  Slot {selectedOffer?.slotId} · {selectedOffer?.serviceType} · {selectedOffer?.windowLabel}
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
                  AI Requests (Units)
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
                  Validate Escrow Parameters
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
                    Capacity / Bond Check Failed (Fail-Closed)
                  </p>
                  <p className="mt-1 text-muted-foreground">{rejectionNotice}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Step 3: Live Diana 9800 Execution */}
      <div className="mt-8">
        <LiveDianaEscrowPanel
          wallet={wallet}
          providerId={selectedOffer?.providerId ?? "provider-swift-01"}
          slotId={selectedOffer?.slotId ?? "slot-2026-12-01-a"}
          units={units}
          pricePerUnitFusd={selectedOffer?.pricePerUnitFusd ?? 0.25}
          minSuccessBps={minSuccessBps}
          maxP95Ms={maxP95Ms}
          termsHash={
            selectedOffer?.termsHash ??
            "0x1111111111111111111111111111111111111111111111111111111111111111"
          }
          slotTermsHash={
            selectedOffer?.slotTermsHash ??
            "0xaaaa11111111111111111111111111111111111111111111111111111111aaaa"
          }
          preSignedOffer={
            selectedOffer
              ? preSignedOffers?.[`${selectedOffer.providerId}:${selectedOffer.slotId}`] ??
                preSignedOffers?.[selectedOffer.providerId] ??
                null
              : null
          }
          onGoToSettlement={onGoToSettlement}
        />
      </div>
    </div>
  );
}
