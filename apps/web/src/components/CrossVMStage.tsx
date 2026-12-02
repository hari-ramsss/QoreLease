import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowRight, RotateCcw, ShieldAlert, CheckCircle2 } from "lucide-react";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { SplitBar } from "@/components/uibrik/split-bar/split-bar";
import { JOB_STATUSES } from "@/data/statuses";
import type { JobStep } from "@/types/qorelease";

interface TraceStep {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  evmAction: string;
  evmState: string;
  nativeAction: string;
  nativeState: string;
  bridgeNote: string;
  status: JobStep;
  capacityBooked: number;
  capacityRejected: number;
  escrowFusd: number;
  bondLockedUqor: number;
}

const TRACE_STEPS: TraceStep[] = [
  {
    id: "brief",
    number: "01",
    title: "Create a provider-authorized request",
    subtitle: "Buyer terms must match the provider's EIP-712 offer before acceptance.",
    evmAction: "createRequest(request, providerOffer, signature)",
    evmState: "Created · no fUSD transferred yet",
    nativeAction: "Provider registration and slot publication",
    nativeState: "Native owner registers payout; slot terms and window are stored",
    bridgeNote: "Provider signs terms and payout off-chain; Buyer submits on EVM",
    status: "created",
    capacityBooked: 0,
    capacityRejected: 0,
    escrowFusd: 23.8,
    bondLockedUqor: 0,
  },
  {
    id: "reserve",
    number: "02",
    title: "Fund and reserve capacity",
    subtitle: "acceptOffer() transfers fUSD, then calls Native Reserve through 0x0901.",
    evmAction: "acceptOffer(jobId) → transferFrom + synchronous bridge call",
    evmState: "Reserved only after Native returns the matching job, terms, units, and payout",
    nativeAction: "ExecuteMsg::Reserve { job_id, provider_id, slot_id, start_time, end_time, … }",
    nativeState: "Exact slot window checked · capacity and QOR bond are locked",
    bridgeNote: "0x0901 bridge returns a deterministic 256-byte v2 Cross-VM response",
    status: "reserved",
    capacityBooked: 70,
    capacityRejected: 0,
    escrowFusd: 23.8,
    bondLockedUqor: 70000,
  },
  {
    id: "rollback",
    number: "03",
    title: "Overbooking atomically rejected",
    subtitle: "A second buyer asks for 50 units with only 30 free. CosmWasm rejects the reservation.",
    evmAction: "acceptOffer(jobId) REVERTS · rejected buyer funds and allowance unchanged",
    evmState: "EVM-side atomic rollback leaves buyer fUSD and allowance untouched",
    nativeAction: "Native Reserve → InsufficientCapacity",
    nativeState: "First 70-unit reservation remains; rejected reservation is not stored",
    bridgeNote: "Native InsufficientCapacity aborts EVM acceptOffer in the same transaction",
    status: "rolled_back",
    capacityBooked: 70,
    capacityRejected: 50,
    escrowFusd: 23.8,
    bondLockedUqor: 70000,
  },
  {
    id: "settle",
    number: "04",
    title: "Settle evidence or resolve a default",
    subtitle: "Two monitor signatures support settlement; the explicit timeout path refunds the buyer and applies the agreed bond penalty.",
    evmAction: "settleWithEvidence(reports, signatures) · finalizeTimeout(jobId) · refund(jobId)",
    evmState: "Provider payout and buyer remainder are derived from accepted delivery",
    nativeAction: "Native Finalize · Native Release · Native TimeoutReservation",
    nativeState: "Finalize pays/releases bond; Release handles pre-start cancellation; timeout penalizes default",
    bridgeNote: "Normal path: Native Finalize. Pre-start cancel: Native Release. Timeout after endTime + 1 hour: Native TimeoutReservation.",
    status: "settled",
    capacityBooked: 70,
    capacityRejected: 0,
    escrowFusd: 23.8,
    bondLockedUqor: 0,
  },
];

export function CrossVMStage({
  variant = "full",
}: {
  variant?: "full" | "presentation";
} = {}) {
  const [activeIdx, setActiveIdx] = useState(1);
  const current = TRACE_STEPS[activeIdx];

  if (variant === "presentation") {
    return (
      <section className="flex flex-col gap-4">
        <div>
          <p className="t-label text-muted-foreground">Dual-VM Execution Scene</p>
          <h2 className="mt-1 font-display text-[clamp(1.6rem,2.3vw,2.15rem)] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground">
            One transaction spans EVM escrow and Native capacity.
          </h2>
          <p className="mt-1.5 max-w-[74ch] text-[14px] text-muted-foreground">
            Protocol sequence and reference values. Local Rust tests, local EVM mocks, and live Diana reads are separate evidence; this stage itself is an explanation, not a transaction.
          </p>
        </div>

        {/* Horizontal 4-step selector bar (no nested sticky) */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {TRACE_STEPS.map((step, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`flex flex-col gap-1 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-card shadow-xs"
                    : "border-border bg-background/60 hover:bg-card"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[12px] font-semibold tabular ${
                      active ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    STEP {step.number}
                  </span>
                  {active && <ArrowRight className="size-3.5 shrink-0 text-primary" />}
                </div>
                <span className="text-[13px] font-medium leading-snug text-foreground">
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Full-width Architecture Detail Stage */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
            <div>
              <span className="font-mono text-[12px] text-muted-foreground">
                STEP {current.number} · {current.bridgeNote}
              </span>
              <h3 className="t-h3 mt-0.5 text-foreground">{current.title}</h3>
            </div>
            <StatusBadge status={current.status} statuses={JOB_STATUSES} size="md" />
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="mt-4 flex flex-col gap-3.5"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-border bg-background p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-label text-muted-foreground">
                      EVM lane · Diana target 9800
                    </span>
                    <span className="font-mono text-[12px] text-primary">
                      QoreLeaseEscrow
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-[13px] leading-relaxed text-foreground break-all">
                    {current.evmAction}
                  </p>
                  <p className="mt-2.5 border-t border-border pt-2 text-[13px] text-muted-foreground">
                    {current.evmState}
                  </p>
                </div>

                <div className="rounded-lg border border-border bg-background p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-label text-muted-foreground">
                      Native Lane · CosmWasm
                    </span>
                    <span className="font-mono text-[12px] text-chart-2">
                      qorelease-registry
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-[13px] leading-relaxed text-foreground break-all">
                    {current.nativeAction}
                  </p>
                  <p className="mt-2.5 border-t border-border pt-2 text-[13px] text-muted-foreground">
                    {current.nativeState}
                  </p>
                </div>
              </div>

              <SplitBar
                title="Reference Slot Capacity (100 units)"
                total={100}
                showList={false}
                className="max-w-none"
                items={[
                  {
                    label: "Reserved (Job #1)",
                    value: current.capacityBooked,
                    color: "var(--chart-1)",
                  },
                  ...(current.capacityRejected > 0
                    ? [
                        {
                          label: "Rejected Overbook",
                          value: 0,
                          color: "var(--destructive)",
                        },
                      ]
                    : []),
                ]}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-[13px]">
                <div className="flex items-center gap-2 text-foreground">
                  {current.status === "rolled_back" ? (
                    <ShieldAlert className="size-4 text-destructive" />
                  ) : current.status === "settled" ? (
                    <CheckCircle2 className="size-4 text-chart-2" />
                  ) : (
                    <RotateCcw className="size-4 text-primary" />
                  )}
                  <span>
                    Escrow:{" "}
                    <strong className="font-mono tabular">
                      {current.escrowFusd.toFixed(2)} fUSD
                    </strong>
                    {" · "}
                    Locked Bond:{" "}
                    <strong className="font-mono tabular">
                      {current.bondLockedUqor.toLocaleString()} uQOR
                    </strong>
                  </span>
                </div>
                <span className="font-mono text-muted-foreground">
                  {current.capacityRejected > 0
                    ? "50u request reverted"
                    : `${100 - current.capacityBooked}u available`}
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>
    );
  }

  return (
    <section id="cross-vm-stage" className="screen-band border-b border-border">
      <div className="wrap">
        <div className="max-w-[64ch]">
          <p className="t-label text-muted-foreground">
            Dual-VM Execution Scene
          </p>
          <h2 className="t-h2 mt-3 text-foreground">
            One transaction spans EVM escrow and Native capacity.
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Protocol sequence and reference values. Local Rust tests, local EVM mocks, and live Diana reads are separate evidence; this stage itself is an explanation, not a transaction.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left step selector */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            {TRACE_STEPS.map((step, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`flex items-start gap-4 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-card shadow-xs"
                      : "border-border bg-background/60 hover:bg-card"
                  }`}
                >
                  <span
                    className={`mt-0.5 font-mono text-sm font-semibold tabular ${
                      active ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {step.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">
                        {step.title}
                      </span>
                      {active && (
                        <ArrowRight className="size-4 shrink-0 text-primary" />
                      )}
                    </div>
                    <p className="mt-1 text-[14px] leading-snug text-muted-foreground">
                      {step.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right sticky product assembly stage */}
          <div className="lg:sticky lg:top-24 lg:col-span-7">
            <div className="rounded-xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span className="font-mono text-[13px] text-muted-foreground">
                    STEP {current.number} · {current.bridgeNote}
                  </span>
                  <h3 className="t-h3 mt-0.5 text-foreground">{current.title}</h3>
                </div>
                <StatusBadge
                  status={current.status}
                  statuses={JOB_STATUSES}
                  size="md"
                />
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className="mt-5 flex flex-col gap-4"
                >
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-border bg-background p-4">
                      <div className="flex items-center justify-between">
                        <span className="t-label text-muted-foreground">
                          EVM lane · Diana target 9800 (not connected here)
                        </span>
                        <span className="font-mono text-[13px] text-primary">
                          QoreLeaseEscrow
                        </span>
                      </div>
                      <p className="mt-2.5 font-mono text-[13px] leading-relaxed text-foreground break-all">
                        {current.evmAction}
                      </p>
                      <p className="mt-3 border-t border-border pt-2.5 text-[13px] font-medium text-muted-foreground">
                        {current.evmState}
                      </p>
                    </div>

                    <div className="rounded-lg border border-border bg-background p-4">
                      <div className="flex items-center justify-between">
                        <span className="t-label text-muted-foreground">
                          Native Lane · CosmWasm
                        </span>
                        <span className="font-mono text-[13px] text-chart-2">
                          qorelease-registry
                        </span>
                      </div>
                      <p className="mt-2.5 font-mono text-[13px] leading-relaxed text-foreground break-all">
                        {current.nativeAction}
                      </p>
                      <p className="mt-3 border-t border-border pt-2.5 text-[13px] font-medium text-muted-foreground">
                        {current.nativeState}
                      </p>
                    </div>
                  </div>

                  <div className="pt-1">
                    <SplitBar
                      title="Reference Slot Capacity (100 units)"
                      total={100}
                      showList={false}
                      className="max-w-none"
                      items={[
                        {
                          label: "Reserved (Job #1)",
                          value: current.capacityBooked,
                          color: "var(--chart-1)",
                        },
                        ...(current.capacityRejected > 0
                          ? [
                              {
                                label: "Rejected Overbook",
                                value: 0,
                                color: "var(--destructive)",
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-3 text-[13px]">
                    <div className="flex items-center gap-2 text-foreground">
                      {current.status === "rolled_back" ? (
                        <ShieldAlert className="size-4 text-destructive" />
                      ) : current.status === "settled" ? (
                        <CheckCircle2 className="size-4 text-chart-2" />
                      ) : (
                        <RotateCcw className="size-4 text-primary" />
                      )}
                      <span>
                        Escrow: <strong className="font-mono tabular">{current.escrowFusd.toFixed(2)} fUSD</strong>
                        {" · "}
                        Locked Bond: <strong className="font-mono tabular">{current.bondLockedUqor.toLocaleString()} uQOR</strong>
                      </span>
                    </div>
                    <span className="font-mono text-muted-foreground">
                      {current.capacityRejected > 0
                        ? "50u request reverted"
                        : `${100 - current.capacityBooked}u available`}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
