import { ArrowRight } from "lucide-react";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { DIANA_GATES } from "@/data/fixtures";
import { GATE_STATUSES } from "@/data/statuses";
import type { WorkspaceTab } from "@/types/qorelease";

interface LandingSectionsProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

export function ProblemSection() {
  return (
    <section className="screen-band border-b border-border">
      <div className="wrap grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <p className="t-label text-muted-foreground">Why Shared Authority Matters</p>
          <h2 className="t-h2 mt-3 text-foreground">
            API capacity fails when money and inventory live in different worlds.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Standard inference endpoints can overcommit capacity and leave SLAs
            to trust. QoreLease's local contracts place capacity inventory and
            QOR service bonds on Native CosmWasm, with fUSD escrow and measured
            settlement on EVM. Diana product deployment remains unverified.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          <div className="rounded-xl border border-border bg-card p-6">
            <span className="font-mono text-[13px] text-muted-foreground">
              01 · DOUBLE-BOOKING RISK
            </span>
            <h3 className="t-h3 mt-2 text-foreground">
              Fail-closed capacity
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              If a Native slot lacks free units or sufficient QOR service bond,
              the 0x0901 bridge call reverts the EVM escrow transaction before
              any fUSD is captured.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
            <span className="font-mono text-[13px] text-muted-foreground">
              02 · UNVERIFIED SLAs
            </span>
            <h3 className="t-h3 mt-2 text-foreground">
              Derived breach flag
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Two authorized monitors sign EIP-712 delivery metrics. The EVM
              contract derives the SLA breach flag itself and refunds undelivered
              units automatically.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
            <span className="font-mono text-[13px] text-muted-foreground">
              03 · STAKING ELIGIBILITY
            </span>
            <h3 className="t-h3 mt-2 text-foreground">
              Isolated delegation query
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Provider registration checks delegated QOR stake on Native and
              separates it from the liquid QOR service bond locked per active
              job.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
            <span className="font-mono text-[13px] text-muted-foreground">
              04 · PROPORTIONAL PAYOUT
            </span>
            <h3 className="t-h3 mt-2 text-foreground">
              Unit-accurate settlement
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Delivered units pay out to the provider in fUSD. Unfulfilled units
              return to the buyer in the same settlement call, with bond
              slashing on SLA breach.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function RolesSection({ onNavigate }: LandingSectionsProps) {
  return (
    <section className="screen-band border-b border-border">
      <div className="wrap">
        <div className="max-w-[58ch]">
          <p className="t-label text-muted-foreground">Workspaces</p>
          <h2 className="t-h2 mt-3 text-foreground">
            Built for buyers booking capacity and providers staking collateral.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-7 lg:col-span-7">
            <div>
              <span className="font-mono text-[13px] text-primary">
                BUYER WORKSPACE
              </span>
              <h3 className="t-h3 mt-2 text-foreground">
                Compare offers, lock fUSD, and verify delivery receipts.
              </h3>
              <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-muted-foreground">
                Compare sample offers in a BarList and inspect a separate local
                Anvil contract run. The browser-only booking and settlement
                controls are explicitly simulations.
              </p>
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
              <span className="font-mono text-[13px] text-muted-foreground">
                Escrow · Refunds · Receipts
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={() => onNavigate("buyer")}
              >
                Open Buyer Workspace
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-7 lg:col-span-5">
            <div>
              <span className="font-mono text-[13px] text-chart-2">
                PROVIDER WORKSPACE
              </span>
              <h3 className="t-h3 mt-2 text-foreground">
                Inspect sample collateral and simulate a capacity offer.
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                Fixture bond values and browser state show the planned provider
                flow. No Native provider registration, bond transaction, or
                PublishSlot transaction is made from this workspace.
              </p>
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
              <span className="font-mono text-[13px] text-muted-foreground">
                CosmWasm · QOR Bond
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onNavigate("provider")}
              >
                Open Provider
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function EvidenceSection({ onNavigate }: LandingSectionsProps) {
  return (
    <section className="screen-band">
      <div className="wrap grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <p className="t-label text-muted-foreground">Verification &amp; Scope</p>
          <h2 className="t-h2 mt-3 text-foreground">
            Local suites verified. Diana gates tracked openly.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Local CosmWasm, Foundry EVM, and TypeScript adapter suites pass
            against mocked bridge and staking state. Live Diana testnet gates
            G0-A through G0-E remain open pending governance upload and
            allowlisting.
          </p>

          <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-card p-5 text-[14px]">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">CosmWasm registry tests</span>
              <span className="font-mono font-medium text-foreground">12 passed (local)</span>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-muted-foreground">Foundry EVM escrow tests</span>
              <span className="font-mono font-medium text-foreground">16 passed (local)</span>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-muted-foreground">Adapter &amp; E2E workload</span>
              <span className="font-mono font-medium text-foreground">9 passed · 70 units</span>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-muted-foreground">Optimized Wasm artifact</span>
              <span className="font-mono font-medium text-foreground">272,021 bytes</span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={() => onNavigate("diana")}
            >
              Inspect Diana Telemetry
              <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onNavigate("monitors")}
            >
              Monitor Feed
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-7">
          {DIANA_GATES.map((gate) => (
            <div
              key={gate.id}
              className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[13px] font-semibold text-foreground">
                    {gate.id}
                  </span>
                  <span className="font-medium text-foreground">
                    {gate.name}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {gate.summary}
                </p>
              </div>
              <div className="shrink-0">
                <StatusBadge
                  status={gate.status}
                  statuses={GATE_STATUSES}
                  size="sm"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
