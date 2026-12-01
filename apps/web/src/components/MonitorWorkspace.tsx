import { useMemo } from "react";
import { EventFeed, type FeedEvent } from "@/components/uibrik/event-feed/event-feed";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { JOB_STATUSES } from "@/data/statuses";
import type { LocalEvmDemoResult, SimJob } from "@/types/qorelease";

interface MonitorWorkspaceProps {
  jobs: SimJob[];
  localEvmDemo: LocalEvmDemoResult | null;
}

export function MonitorWorkspace({ jobs, localEvmDemo }: MonitorWorkspaceProps) {
  const feedEvents = useMemo<FeedEvent[]>(() => {
    if (!localEvmDemo) return [];
    return [
      {
        title: "Local EVM receipt verified · Anvil 31337",
        detail: "settleWithEvidence succeeded at block " + localEvmDemo.settlementBlock,
        value: localEvmDemo.settlementHash.slice(0, 12) + "…",
      },
      ...localEvmDemo.monitors.map((monitor, index) => ({
        title: "Monitor " + (index + 1) + " · local EIP-712 signature",
        detail: monitor.report.deliveredUnits + "/" + monitor.report.attemptedUnits + " delivered · p95 " + monitor.report.p95LatencyMs + " ms",
        value: monitor.monitor.slice(0, 10) + "…",
      })),
      {
        title: "Local overbooking transaction reverted",
        detail: localEvmDemo.rejectedUnits + " requested with " + localEvmDemo.availableAfterRejection + " units remaining · buyer funds unchanged",
        value: localEvmDemo.rejectedHash.slice(0, 12) + "…",
      },
    ];
  }, [localEvmDemo]);

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">Monitor evidence · Diana 9800</p>
          <h1 className="t-h2 mt-2 text-foreground">Signed observations and settlement receipts</h1>
          <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">
            QoreLeaseEscrow (0x78d87D…6938) verifies two distinct authorized EIP-712 monitor signatures before deriving SLA compliance and triggering Cross-VM settlement.
          </p>
        </div>
        <StatusBadge
          status="quorum"
          statuses={{ quorum: { label: "Protocol requires 2 distinct monitors", color: "#0f52ba", icon: "dot" } }}
          size="md"
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                name: "Primary Monitor (Diana 9800)",
                address: "0x4bC53297B0a13697EEB8e0Cc33571013CBA64c7C",
                badge: "Authorized · Block 11091682",
                color: "#16a35a",
                note: "Authorized via DeployQoreLease.s.sol on QoreLeaseEscrow (0x78d87D…6938).",
              },
              {
                name: "Co-Monitor Quorum Slot",
                address: "2-of-2 Distinct EIP-712 Signers",
                badge: "Protocol Rule",
                color: "#0f52ba",
                note: "Settlement requires two distinct authorized monitor signatures over identical delivery metrics.",
              },
            ].map((monitor) => (
              <div key={monitor.name} className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="t-label text-muted-foreground">{monitor.name}</span>
                  <StatusBadge status="m" statuses={{ m: { label: monitor.badge, color: monitor.color, icon: "dot" } }} size="sm" />
                </div>
                <p className="mt-3 break-all font-mono text-sm font-medium text-foreground">{monitor.address}</p>
                <p className="mt-2 text-[13px] text-muted-foreground">{monitor.note}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
            <p className="t-label text-muted-foreground">On-chain verdict rule</p>
            <h2 className="t-h3 mt-1 text-foreground">Escrow derives the SLA breach from signed metrics</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              The Solidity contract checks two distinct authorized monitor signatures and matching job, terms, attempted units, delivered units, and result hash. It derives the breach from delivered units and the signed p95 measurements; monitors do not sign a breach boolean.
            </p>

            {localEvmDemo ? (
              <div className="mt-5 flex flex-col gap-3">
                {localEvmDemo.monitors.map((monitor, index) => (
                  <details key={monitor.monitor} className="rounded-lg border border-border bg-background p-4">
                    <summary className="cursor-pointer text-[13px] font-medium text-foreground">Locally generated EIP-712 signature {index + 1} · {monitor.monitor}</summary>
                    <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{monitor.signature}</p>
                    <p className="mt-2 font-mono text-[12px] text-muted-foreground">job {localEvmDemo.jobId} · {monitor.report.deliveredUnits}/{monitor.report.attemptedUnits} delivered · p95 {monitor.report.p95LatencyMs} ms · result hash {monitor.report.resultsHash}</p>
                  </details>
                ))}
                <div className="rounded-lg border border-emerald-600/30 bg-emerald-500/5 p-4">
                  <p className="text-[13px] font-semibold text-foreground">Verified local EVM settlement receipt · chain 31337</p>
                  <p className="mt-1 break-all font-mono text-[12px] text-muted-foreground">{localEvmDemo.settlementHash} · block {localEvmDemo.settlementBlock}</p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{localEvmDemo.providerPaid} fUSD paid to the signed provider payout; escrow balance ended at {localEvmDemo.escrowAfterSettlement}.</p>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-lg border border-border bg-background p-4 text-[13px] text-muted-foreground">
                No signed monitor reports submitted yet on Diana 9800. Once a Buyer job is Reserved, monitors submit 2-of-2 EIP-712 reports to settle on-chain.
              </div>
            )}

            <div className="mt-4 rounded-lg border border-border bg-background p-4 font-mono text-[12px] text-muted-foreground">
              Escrow Contract: 0x78d87D3818226f37892F0AEa3fd8F871DE796938 · Native Registry: qor15y6jsaha7ehetf2fwr8fvgxpa98w2a3m0q4rva09tfrtqlk33ffq8csaaz
            </div>
          </div>

          {jobs.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-6">
              <p className="t-label text-muted-foreground">Session Jobs</p>
              <div className="mt-4 flex flex-col gap-3">
                {jobs.map((job) => (
                  <div key={job.jobId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4">
                    <div>
                      <p className="font-medium text-foreground">{job.archetype} · {job.units} units</p>
                      <p className="mt-1 font-mono text-[12px] text-muted-foreground">{job.jobId} · delivered={job.deliveredUnits} · p95={job.observedP95Ms} ms</p>
                    </div>
                    <StatusBadge status={job.state} statuses={JOB_STATUSES} size="sm" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          {feedEvents.length > 0 ? (
            <EventFeed title="Monitor & settlement feed" events={feedEvents} visible={5} interval={2.8} className="max-w-none" />
          ) : (
            <div className="w-full rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
              No settlement events recorded yet on Diana 9800. Book a job in Buyer Workspace to observe live Cross-VM reserve and monitor settlement events.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
