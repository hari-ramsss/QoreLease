import { useState } from "react";
import { Plus } from "lucide-react";
import { SplitBar } from "@/components/uibrik/split-bar/split-bar";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import type { ProviderOffer, SimJob } from "@/types/qorelease";

interface ProviderWorkspaceProps {
  offers: ProviderOffer[];
  jobs: SimJob[];
  onPublishSlot: (offer: ProviderOffer) => void;
}

export function ProviderWorkspace({
  offers,
  jobs,
  onPublishSlot,
}: ProviderWorkspaceProps) {
  const [providerId, setProviderId] = useState("provider-edge-04");
  const [slotId, setSlotId] = useState(
    `slot-2026-12-01-${String.fromCharCode(97 + offers.length)}`
  );
  const [totalUnits, setTotalUnits] = useState(200);
  const [pricePerUnit, setPricePerUnit] = useState(0.27);
  const [p95LatencyMs, setP95LatencyMs] = useState(410);
  const [bondAvailable, setBondAvailable] = useState(300000);

  const totalBondAvailable = offers.reduce(
    (sum, o) => sum + o.bondAvailableUqor,
    0
  );
  const totalBondLocked = jobs
    .filter((j) => j.state === "reserved")
    .reduce((sum, j) => sum + j.bondLockedUqor, 0);
  const totalBondSlashed = jobs.reduce((sum, j) => sum + j.bondSlashedUqor, 0);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerId.trim() || !slotId.trim() || totalUnits <= 0) return;

    const newOffer: ProviderOffer = {
      id: `offer-${Date.now()}`,
      source: "local-ui-simulation",
      archetype: "Atlas",
      tagline: "Published local capacity slot",
      providerId: providerId.trim(),
      slotId: slotId.trim(),
      serviceType: "invoice-extraction-v1",
      pricePerUnitFusd: Number(pricePerUnit),
      availableUnits: totalUnits,
      totalUnits,
      p95LatencyMs,
      successRateBps: 9900,
      windowLabel: "15m window · custom",
      bondAvailableUqor: bondAvailable,
      bondPerUnitUqor: 1000,
      termsHash:
        "0x4444444444444444444444444444444444444444444444444444444444444444",
      slotTermsHash:
        "0xdddd44444444444444444444444444444444444444444444444444444444dddd",
      accent: "#0d9488",
    };

    onPublishSlot(newOffer);
    setSlotId(`slot-2026-12-01-${String.fromCharCode(98 + offers.length)}`);
  };

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">
            Native CosmWasm Registry
          </p>
          <h1 className="t-h2 mt-2 text-foreground">
            Provider collateral, staking eligibility, and slot inventory
          </h1>
        </div>
        <StatusBadge
          status="eligible"
          statuses={{
            eligible: {
              label: "Staking Query Mocked Locally",
              color: "#0d9488",
              icon: "dot",
            },
          }}
          size="md"
        />
      </div>

      {/* Bond KPIs */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] font-medium text-muted-foreground">
            Sample / simulated available service bond
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {totalBondAvailable.toLocaleString()} uQOR
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Fixture amounts or provider-entered UI values; not queried from Native.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] font-medium text-muted-foreground">
            UI-simulated locked bond
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {totalBondLocked.toLocaleString()} uQOR
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Native release is covered by local Rust tests; these workspace totals are browser state.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-[13px] font-medium text-muted-foreground">
            Slashed for SLA Breach
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular text-foreground">
            {totalBondSlashed.toLocaleString()} uQOR
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Penalty deducted on failed delivery terms
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 rounded-xl border border-border bg-card p-5 text-[13px] sm:grid-cols-2 lg:grid-cols-5">
        <div><p className="text-muted-foreground">Registered provider</p><p className="mt-1 font-medium text-foreground">No live registry query</p></div>
        <div><p className="text-muted-foreground">Eligibility</p><p className="mt-1 font-medium text-foreground">Mocked staking in Native tests</p></div>
        <div><p className="text-muted-foreground">Available / locked bond</p><p className="mt-1 font-medium text-foreground">Fixture / UI simulation</p></div>
        <div><p className="text-muted-foreground">Published Native slots</p><p className="mt-1 font-medium text-foreground">None verified</p></div>
        <div><p className="text-muted-foreground">Local simulated slots</p><p data-testid="local-simulated-slot-count" className="mt-1 font-medium text-foreground">{offers.filter((offer) => offer.source === "local-ui-simulation").length}</p></div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Active Slot SplitBars */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {offers.map((offer) => {
            const reserved = offer.totalUnits - offer.availableUnits;
            return (
              <div
                key={offer.id}
                className="rounded-xl border border-border bg-card p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">
                        {offer.archetype} · {offer.providerId}
                      </span>
                      <span className="font-mono text-[13px] text-muted-foreground">
                        {offer.slotId} · {offer.source === "sample-fixture" ? "sample fixture" : "local UI simulation"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {offer.pricePerUnitFusd.toFixed(2)} fUSD/unit · p95{" "}
                      {offer.p95LatencyMs} ms · Free bond{" "}
                      {offer.bondAvailableUqor.toLocaleString()} uQOR
                    </p>
                  </div>
                  <span className="font-mono text-[13px] font-medium tabular text-foreground">
                    {offer.availableUnits} / {offer.totalUnits} u free
                  </span>
                </div>

                <SplitBar
                  title="Slot Allocation"
                  total={offer.totalUnits}
                  showList={false}
                  className="max-w-none"
                  items={[
                    {
                      label: "Reserved",
                      value: reserved,
                      color: offer.accent,
                    },
                  ]}
                />
              </div>
            );
          })}
        </div>

        {/* Right: Publish Capacity Slot */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handlePublish}
            className="rounded-xl border border-border bg-card p-6"
          >
            <p className="t-label text-muted-foreground">Local UI simulation · no Native transaction</p>
            <h2 className="t-h3 mt-1 text-foreground">
              Create Simulated Capacity Offer
            </h2>
            <p className="mt-1.5 text-[14px] text-muted-foreground">
              Adds an editable sample offer to this browser session. It does not register a provider or call Native `PublishSlot`.
            </p>

            <div className="mt-5 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Provider ID
                </span>
                <input
                  type="text"
                  value={providerId}
                  onChange={(e) => setProviderId(e.target.value)}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Slot ID
                </span>
                <input
                  type="text"
                  value={slotId}
                  onChange={(e) => setSlotId(e.target.value)}
                  className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    Total Units
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    value={totalUnits}
                    onChange={(e) => setTotalUnits(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    Price (fUSD/unit)
                  </span>
                  <input
                    type="number"
                    min={0.05}
                    max={10}
                    step={0.01}
                    value={pricePerUnit}
                    onChange={(e) => setPricePerUnit(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    p95 Latency (ms)
                  </span>
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    step={10}
                    value={p95LatencyMs}
                    onChange={(e) => setP95LatencyMs(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-muted-foreground">
                    Bond (uQOR)
                  </span>
                  <input
                    type="number"
                    min={10000}
                    step={10000}
                    value={bondAvailable}
                    onChange={(e) => setBondAvailable(Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                </label>
              </div>

              <button type="submit" className="btn-primary mt-2 w-full">
                <Plus className="size-4" />
                Create Local Simulated Slot
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
