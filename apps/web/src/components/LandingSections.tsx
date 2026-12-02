import { ArrowRight } from "lucide-react";
import type { WorkspaceTab } from "@/types/qorelease";

interface LandingSectionsProps {
  onNavigate: (tab: WorkspaceTab) => void;
  variant?: "full" | "presentation";
}

export function ProblemSection({
  variant = "full",
}: {
  variant?: "full" | "presentation";
} = {}) {
  if (variant === "presentation") {
    return (
      <section className="flex flex-col gap-4">
        <div>
          <p className="t-label text-muted-foreground">Why Cross-VM Authority Matters</p>
          <h2 className="mt-1.5 font-display text-[clamp(1.65rem,2.4vw,2.25rem)] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground">
            Compute markets fail when payment escrow and capacity bonds live apart.
          </h2>
          <p className="mt-2 max-w-[70ch] text-[15px] leading-relaxed text-muted-foreground">
            Off-chain APIs can oversell GPUs and leave SLA enforcement to trust,
            while single-VM contracts lack native staking awareness. QoreLease
            splits authority cleanly: Native CosmWasm enforces QOR service bonds
            and slot inventory, while EVM handles fUSD escrow and 2-of-2
            EIP-712 settlement.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <span className="font-mono text-[12px] text-muted-foreground">
              01 · DOUBLE-BOOKING RISK
            </span>
            <h3 className="t-h3 mt-1.5 text-foreground">Fail-closed capacity</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              If a Native slot lacks free units or sufficient QOR service bond,
              the 0x0901 bridge call reverts the EVM escrow transaction before
              any fUSD is captured.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <span className="font-mono text-[12px] text-muted-foreground">
              02 · UNVERIFIED SLAs
            </span>
            <h3 className="t-h3 mt-1.5 text-foreground">Derived breach flag</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Two authorized monitors sign EIP-712 delivery metrics. The EVM
              contract derives the SLA breach flag itself and refunds undelivered
              units automatically.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <span className="font-mono text-[12px] text-muted-foreground">
              03 · STAKING ELIGIBILITY
            </span>
            <h3 className="t-h3 mt-1.5 text-foreground">Isolated delegation query</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Provider registration checks delegated QOR stake on Native and
              separates it from the liquid QOR service bond locked per active
              job.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <span className="font-mono text-[12px] text-muted-foreground">
              04 · PROPORTIONAL PAYOUT
            </span>
            <h3 className="t-h3 mt-1.5 text-foreground">Unit-accurate settlement</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Delivered units pay out to the provider in fUSD. Unfulfilled units
              return to the buyer in the same settlement call, with bond
              slashing on SLA breach.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="screen-band border-b border-border">
      <div className="wrap grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <p className="t-label text-muted-foreground">Why Cross-VM Authority Matters</p>
          <h2 className="t-h2 mt-3 text-foreground">
            Compute markets fail when payment escrow and capacity bonds live apart.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Off-chain APIs can oversell GPUs and leave SLA enforcement to trust,
            while single-VM contracts lack native staking awareness. QoreLease
            splits authority cleanly: Native CosmWasm enforces QOR service bonds
            and slot inventory, while EVM handles fUSD escrow and 2-of-2
            EIP-712 settlement.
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

export function RolesSection({ onNavigate, variant = "full" }: LandingSectionsProps) {
  if (variant === "presentation") {
    return (
      <section className="flex flex-col gap-6">
        <div>
          <p className="t-label text-muted-foreground">Workspaces</p>
          <h2 className="t-h2 mt-2 text-foreground">
            Built for buyers booking capacity and providers staking collateral.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-6">
            <div>
              <span className="font-mono text-[12px] text-primary">
                BUYER WORKSPACE
              </span>
              <h3 className="t-h3 mt-2 text-foreground">
                Compare offers, lock fUSD, and verify delivery receipts.
              </h3>
              <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">
                Compare provider offers, approve fUSD, and sign{" "}
                <code className="font-mono text-[13px] text-foreground">acceptOffer</code>{" "}
                from your wallet on Diana 9800 to atomically lock Native slot
                capacity and QOR bond in the same transaction.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
              <span className="font-mono text-[12px] text-muted-foreground">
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

          <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-6">
            <div>
              <span className="font-mono text-[12px] text-chart-2">
                PROVIDER WORKSPACE
              </span>
              <h3 className="t-h3 mt-2 text-foreground">
                Inspect live QOR collateral and manage capacity slots.
              </h3>
              <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">
                Query live provider stake, liquid QOR bond, and active slots from{" "}
                <code className="font-mono text-[13px] text-foreground">qorelease_registry</code>{" "}
                on Diana, and sign EIP-712 capacity offers for buyers.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
              <span className="font-mono text-[12px] text-muted-foreground">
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
      </section>
    );
  }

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
                Compare provider offers, approve fUSD, and sign{" "}
                <code className="font-mono text-[13px] text-foreground">acceptOffer</code>{" "}
                from your wallet on Diana 9800 to atomically lock Native slot
                capacity and QOR bond in the same transaction.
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
                Inspect live QOR collateral and manage capacity slots.
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                Query live provider stake, liquid QOR bond, and active slots from{" "}
                <code className="font-mono text-[13px] text-foreground">qorelease_registry</code>{" "}
                on Diana, and sign EIP-712 capacity offers for buyers.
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

export function EvidenceSection({ onNavigate, variant = "full" }: LandingSectionsProps) {
  if (variant === "presentation") {
    return (
      <section className="flex flex-col gap-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="t-label text-muted-foreground">Deployed Protocol · Diana 9800</p>
            <h2 className="t-h2 mt-2 text-foreground">
              Live Cross-VM contracts wired on QoreChain Diana.
            </h2>
            <p className="mt-2.5 max-w-[66ch] text-[15px] leading-relaxed text-muted-foreground">
              Both sides of QoreLease are deployed and mutually bound on Diana
              testnet with post-quantum Dilithium-5 governance and a scoped PQC
              EVM execution window.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={() => onNavigate("buyer")}
            >
              Launch Buyer Workspace
              <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onNavigate("monitors")}
            >
              Monitor Settlement
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-semibold text-foreground">
                EVM Escrow · QoreLeaseEscrow (Chain 9800)
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Deployed · Block 11091682
              </span>
            </div>
            <p className="mt-2 break-all font-mono text-[13px] text-muted-foreground">
              0x78d87D3818226f37892F0AEa3fd8F871DE796938
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-semibold text-foreground">
                Native Registry · qorelease_registry (Code ID 870)
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Proposal #61 &amp; #67 Passed
              </span>
            </div>
            <p className="mt-2 break-all font-mono text-[13px] text-muted-foreground">
              qor15y6jsaha7ehetf2fwr8fvgxpa98w2a3m0q4rva09tfrtqlk33ffq8csaaz
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-semibold text-foreground">
                Cross-VM Identity &amp; Faucet fUSD
              </span>
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                Mutually Wired
              </span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 font-mono text-[13px] text-muted-foreground md:grid-cols-2">
              <p className="break-all">
                Escrow Native ID: qor10rv86wqcyfhn0zf0pt4rlk8cw808j6fcasrrl5
              </p>
              <p className="break-all">
                fUSD: 0x97143B771D34ddb9130b807b135Ae675A5a963CA
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="screen-band">
      <div className="wrap grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <p className="t-label text-muted-foreground">Deployed Protocol · Diana 9800</p>
          <h2 className="t-h2 mt-3 text-foreground">
            Live Cross-VM contracts wired on QoreChain Diana.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Both sides of QoreLease are deployed and mutually bound on Diana
            testnet with post-quantum Dilithium-5 governance and a scoped PQC
            EVM execution window.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={() => onNavigate("buyer")}
            >
              Launch Buyer Workspace
              <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onNavigate("monitors")}
            >
              Monitor Settlement
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-7">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-semibold text-foreground">
                EVM Escrow · QoreLeaseEscrow (Chain 9800)
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Deployed · Block 11091682
              </span>
            </div>
            <p className="mt-1.5 break-all font-mono text-[13px] text-muted-foreground">
              0x78d87D3818226f37892F0AEa3fd8F871DE796938
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-semibold text-foreground">
                Native Registry · qorelease_registry (Code ID 870)
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Proposal #61 Passed
              </span>
            </div>
            <p className="mt-1.5 break-all font-mono text-[13px] text-muted-foreground">
              qor15y6jsaha7ehetf2fwr8fvgxpa98w2a3m0q4rva09tfrtqlk33ffq8csaaz
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[13px] font-semibold text-foreground">
                Cross-VM Identity &amp; Faucet fUSD
              </span>
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                Mutually Wired
              </span>
            </div>
            <p className="mt-1.5 break-all font-mono text-[12px] text-muted-foreground">
              Escrow Native ID: qor10rv86wqcyfhn0zf0pt4rlk8cw808j6fcasrrl5 · fUSD: 0x97143B771D34ddb9130b807b135Ae675A5a963CA
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
