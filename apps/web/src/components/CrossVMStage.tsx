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
    title: "Create & fund job on EVM",
    subtitle: "Buyer locks fUSD in QoreLeaseEscrow against a hashed SLA brief.",
    evmAction: "createAndFundJob(jobId, provider, slotId, 70, termsHash)",
    evmState: "70 units · 23.80 fUSD escrowed",
    nativeAction: "Idle · Slot capacity 100u available",
    nativeState: "100u free · 420,000 uQOR bond ready",
    bridgeNote: "Pending 0x0901 bridge dispatch",
    status: "funded",
    capacityBooked: 0,
    capacityRejected: 0,
    escrowFusd: 23.8,
    bondLockedUqor: 0,
  },
  {
    id: "reserve",
    number: "02",
    title: "Atomic cross-VM reservation",
    subtitle: "0x0901 bridge executes CosmWasm ReserveCapacity inside the same tx.",
    evmAction: "bridge.execute(registry, reserveMsg) -> 224-byte ack",
    evmState: "Job state -> Reserved",
    nativeAction: "ExecuteMsg::ReserveCapacity { units: 70, bond: 70,000 }",
    nativeState: "70u reserved · 30u free · 70,000 uQOR locked",
    bridgeNote: "0x0901 synchronous cross-VM commit",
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
    subtitle: "A second buyer requests 50u when only 30u remain. Native rejects; EVM reverts.",
    evmAction: "Second buyer tx REVERTS · 0.00 fUSD retained",
    evmState: "First buyer 23.80 fUSD untouched",
    nativeAction: "Err(InsufficientCapacity { available: 30, requested: 50 })",
    nativeState: "30u still free · zero partial state",
    bridgeNote: "Bridge error triggers full EVM state rollback",
    status: "rolled_back",
    capacityBooked: 70,
    capacityRejected: 50,
    escrowFusd: 23.8,
    bondLockedUqor: 70000,
  },
  {
    id: "settle",
    number: "04",
    title: "Dual-monitor EIP-712 settlement",
    subtitle: "Two independent monitors sign delivered units and p95 latency.",
    evmAction: "submitEvidenceAndSettle(report, sig1, sig2)",
    evmState: "23.80 fUSD paid to provider · 0.00 refunded",
    nativeAction: "ExecuteMsg::SettleReservation { sla_breached: false }",
    nativeState: "70,000 uQOR bond released to provider",
    bridgeNote: "0x0901 settlement sync complete",
    status: "settled",
    capacityBooked: 70,
    capacityRejected: 0,
    escrowFusd: 23.8,
    bondLockedUqor: 0,
  },
];

export function CrossVMStage() {
  const [activeIdx, setActiveIdx] = useState(1);
  const current = TRACE_STEPS[activeIdx];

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
            Step through the reference 100-unit scenario: book 70 units, reject
            an overlapping 50-unit request with zero retained funds, and settle
            on 2-of-2 signed evidence.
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
                          EVM Lane · Chain 9800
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
