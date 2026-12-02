import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, ArrowDown, Check } from "lucide-react";
import type { PriorityMode, ProviderOffer } from "@/types/qorelease";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";

interface HeroSprintProps {
  offers: ProviderOffer[];
  onSelectOfferForBooking: (offer: ProviderOffer) => void;
  onExploreCrossVm: () => void;
  variant?: "full" | "presentation";
}

const MODES: { id: PriorityMode; label: string }[] = [
  { id: "latency", label: "Lowest latency" },
  { id: "capacity", label: "Most capacity" },
  { id: "price", label: "Lowest price" },
];

export function HeroSprint({
  offers,
  onSelectOfferForBooking,
  onExploreCrossVm,
  variant = "full",
}: HeroSprintProps) {
  const [priority, setPriority] = useState<PriorityMode>("latency");

  const ranked = useMemo(() => {
    const copy = [...offers];
    if (priority === "latency") {
      copy.sort((a, b) => a.p95LatencyMs - b.p95LatencyMs);
    } else if (priority === "capacity") {
      copy.sort((a, b) => b.availableUnits - a.availableUnits);
    } else {
      copy.sort((a, b) => a.pricePerUnitFusd - b.pricePerUnitFusd);
    }
    return copy;
  }, [offers, priority]);

  const leader = ranked[0];

  if (variant === "presentation") {
    return (
      <section className="flex flex-col gap-4">
        {/* Level 1: Hero identity */}
        <div className="flex flex-col gap-2">
          <p className="t-label text-muted-foreground">
            QoreChain Diana Testnet · Chain ID 9800 · Live Cross-VM Protocol
          </p>
          <h1 className="font-display text-[clamp(2rem,3.1vw,3rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-foreground">
            Reserve AI capacity.
            <br />
            Settle on measured delivery.
          </h1>
          <p className="max-w-[66ch] text-[15px] leading-[1.5] text-muted-foreground">
            QoreLease binds EVM fUSD payment escrow and EIP-712 provider offers
            to Native CosmWasm capacity locks and slashable QOR service bonds
            in a single atomic Cross-VM transaction via precompile{" "}
            <code className="font-mono text-[13px] text-foreground">0x0901</code>.
          </p>
        </div>

        {/* Level 2: Actions + compact Native/EVM/SLA strip */}
        <div className="flex flex-col gap-3">
          <div data-buttons className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              className="btn-primary h-10 px-4 text-[14px]"
              onClick={() => leader && onSelectOfferForBooking(leader)}
            >
              Book {leader?.archetype ?? "Provider"} capacity
              <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn-secondary h-10 px-4 text-[14px]"
              onClick={onExploreCrossVm}
            >
              Explore Cross-VM Architecture
              <ArrowDown className="size-4" />
            </button>
          </div>

          <dl className="grid grid-cols-3 gap-4 border-y border-border/80 py-2.5">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
              <dt className="text-[12px] text-muted-foreground">Native Authority</dt>
              <dd className="font-mono text-[12px] font-medium text-foreground">
                CosmWasm · QOR Bond
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
              <dt className="text-[12px] text-muted-foreground">EVM Settlement</dt>
              <dd className="font-mono text-[12px] font-medium text-foreground">
                0x0901 Bridge · fUSD
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
              <dt className="text-[12px] text-muted-foreground">SLA Attestation</dt>
              <dd className="font-mono text-[12px] font-medium text-foreground">
                2-of-2 EIP-712
              </dd>
            </div>
          </dl>
        </div>

        {/* Level 3: Compact Provider Sprint comparison panel */}
        <div className="rounded-xl border border-border bg-card p-3.5 lg:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-[13px] font-medium text-foreground">
                Provider Sprint · invoice-extraction-v1
              </p>
              <StatusBadge
                status="reserved"
                statuses={{ reserved: { label: "Local Sim Ready", color: "#0d9488", icon: "dot" } }}
                size="sm"
              />
            </div>

            <div
              role="radiogroup"
              aria-label="Rank providers by priority"
              className="inline-flex rounded-lg bg-muted p-0.5"
            >
              {MODES.map((m) => {
                const active = priority === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPriority(m.id)}
                    className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {ranked.map((offer, idx) => {
              const isFirst = idx === 0;
              return (
                <motion.button
                  key={offer.id}
                  layout
                  transition={{ type: "spring", stiffness: 360, damping: 32 }}
                  type="button"
                  onClick={() => onSelectOfferForBooking(offer)}
                  className={`group flex flex-col justify-between gap-2 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                    isFirst
                      ? "border-primary/50 bg-secondary/50"
                      : "border-border bg-background hover:bg-secondary/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold text-white"
                        style={{ background: offer.accent }}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-foreground">
                          {offer.archetype}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {offer.providerId}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[13px] font-semibold tabular text-foreground">
                      {offer.pricePerUnitFusd.toFixed(2)} fUSD
                    </span>
                  </div>

                  <p className="truncate text-[11px] text-muted-foreground">
                    {offer.tagline}
                  </p>

                  <div className="grid grid-cols-3 gap-2 border-t border-border/60 pt-2 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">p95</span>
                      <p className="font-mono text-[12px] font-medium tabular text-foreground">
                        {offer.p95LatencyMs} ms
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Free</span>
                      <p className="font-mono text-[12px] font-medium tabular text-foreground">
                        {offer.availableUnits}/{offer.totalUnits} u
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Bond</span>
                      <p className="font-mono text-[12px] font-medium tabular text-foreground">
                        {(offer.bondAvailableUqor / 1000).toFixed(0)}k uQOR
                      </p>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="screen-band border-b border-border">
      <div className="wrap grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
        >
          <p className="t-label text-muted-foreground">
            QoreChain Diana Testnet · Chain ID 9800 · Live Cross-VM Protocol
          </p>
          <h1 className="t-h1 mt-4 text-foreground">
            Reserve AI capacity. Settle on measured delivery.
          </h1>
          <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-muted-foreground">
            QoreLease binds EVM fUSD payment escrow and EIP-712 provider offers
            to Native CosmWasm capacity locks and slashable QOR service bonds
            in a single atomic Cross-VM transaction via precompile{" "}
            <code className="font-mono text-[13px] text-foreground">0x0901</code>.
          </p>

          <div
            data-buttons
            className="mt-8 flex flex-wrap items-center gap-3"
          >
            <button
              type="button"
              className="btn-primary"
              onClick={() => leader && onSelectOfferForBooking(leader)}
            >
              Book {leader?.archetype ?? "Provider"} capacity
              <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onExploreCrossVm}
            >
              Explore Cross-VM Architecture
              <ArrowDown className="size-4" />
            </button>
          </div>

          <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-border pt-6">
            <div>
              <dt className="text-[13px] text-muted-foreground">Native Authority</dt>
              <dd className="mt-1 font-mono text-sm font-medium text-foreground">
                CosmWasm · QOR Bond
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">EVM Settlement</dt>
              <dd className="mt-1 font-mono text-sm font-medium text-foreground">
                0x0901 Bridge · fUSD
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">SLA Attestation</dt>
              <dd className="mt-1 font-mono text-sm font-medium text-foreground">
                2-of-2 EIP-712
              </dd>
            </div>
          </dl>
        </motion.div>

        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.23, 1, 0.32, 1] }}
        >
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="text-[13px] font-medium text-muted-foreground">
                  Provider Sprint · invoice-extraction-v1
                </p>
                <p className="mt-0.5 text-sm font-medium text-foreground">
                  Rank active provider capacity by buyer priority
                </p>
              </div>
              <StatusBadge status="reserved" statuses={{ reserved: { label: "Local Sim Ready", color: "#0d9488", icon: "dot" } }} size="sm" />
            </div>

            <div
              role="radiogroup"
              aria-label="Rank providers by priority"
              className="mt-4 inline-flex rounded-lg bg-muted p-1"
            >
              {MODES.map((m) => {
                const active = priority === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPriority(m.id)}
                    className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              {ranked.map((offer, idx) => {
                const isFirst = idx === 0;
                const utilPct = Math.round(
                  ((offer.totalUnits - offer.availableUnits) / offer.totalUnits) * 100
                );
                return (
                  <motion.button
                    key={offer.id}
                    layout
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    type="button"
                    onClick={() => onSelectOfferForBooking(offer)}
                    className={`group flex w-full flex-col gap-2.5 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                      isFirst
                        ? "border-primary/50 bg-secondary/50"
                        : "border-border bg-background hover:bg-secondary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-[13px] font-semibold text-white"
                          style={{ background: offer.accent }}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">
                              {offer.archetype}
                            </span>
                            <span className="font-mono text-[13px] text-muted-foreground truncate">
                              {offer.providerId}
                            </span>
                          </div>
                          <p className="text-[13px] text-muted-foreground truncate">
                            {offer.tagline}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isFirst && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[13px] font-medium text-primary">
                            <Check className="size-3.5" />
                            Matched
                          </span>
                        )}
                        <span className="font-mono text-sm font-semibold tabular text-foreground">
                          {offer.pricePerUnitFusd.toFixed(2)} fUSD
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 border-t border-border/60 pt-2.5 text-[13px]">
                      <div>
                        <span className="text-muted-foreground">p95 Latency</span>
                        <p className="font-mono font-medium tabular text-foreground">
                          {offer.p95LatencyMs} ms
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Available</span>
                        <p className="font-mono font-medium tabular text-foreground">
                          {offer.availableUnits}/{offer.totalUnits} u ({utilPct}% used)
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Free Bond</span>
                        <p className="font-mono font-medium tabular text-foreground">
                          {(offer.bondAvailableUqor / 1000).toFixed(0)}k uQOR
                        </p>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
